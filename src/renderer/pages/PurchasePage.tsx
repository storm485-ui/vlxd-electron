import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Select, DatePicker, InputNumber, message, Tag, Divider, Row, Col, Input } from 'antd';
import { PlusOutlined, DeleteOutlined, SaveOutlined, ShoppingCartOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { db, generateDocNumber } from '../database';

interface Supplier { id: number; code: string; name: string; }
interface Product { id: number; code: string; name: string; base_unit: string; }
interface Warehouse { id: number; code: string; name: string; }
interface OrderItem { key: string; product_id: number; product_name?: string; quantity: number; unit: string; unit_price: number; amount: number; }
interface PurchaseOrder { id: number; order_number: string; supplier_id: number; supplier_name?: string; order_date: string; total_amount: number; status: string; }

function PurchasePage() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [ordersData, suppliersData, productsData, warehousesData] = await Promise.all([
        db.select<PurchaseOrder>(`SELECT po.*, s.name as supplier_name FROM purchase_orders po LEFT JOIN suppliers s ON po.supplier_id = s.id ORDER BY po.order_date DESC LIMIT 100`),
        db.select<Supplier>('SELECT id, code, name FROM suppliers WHERE is_active = 1'),
        db.select<Product>('SELECT id, code, name, base_unit FROM products WHERE is_active = 1'),
        db.select<Warehouse>('SELECT id, code, name FROM warehouses WHERE is_active = 1')
      ]);
      setOrders(ordersData); setSuppliers(suppliersData); setProducts(productsData); setWarehouses(warehousesData);
    } catch (error) { message.error('Lỗi tải dữ liệu: ' + error); }
    finally { setLoading(false); }
  }

  const handleNewOrder = async () => {
    const orderNumber = await generateDocNumber('PM');
    form.resetFields();
    form.setFieldsValue({ order_number: orderNumber, order_date: dayjs(), warehouse_id: warehouses[0]?.id });
    setOrderItems([]);
    setModalVisible(true);
  };

  const addItem = () => {
    setOrderItems([...orderItems, { key: Date.now().toString(), product_id: 0, quantity: 1, unit: '', unit_price: 0, amount: 0 }]);
  };

  const updateItem = (key: string, field: string, value: any) => {
    setOrderItems(orderItems.map(item => {
      if (item.key !== key) return item;
      const updated = { ...item, [field]: value || 0 };
      if (field === 'product_id') {
        const p = products.find(p => p.id === value);
        if (p) { updated.unit = p.base_unit; updated.product_name = p.name; }
      }
      updated.amount = (updated.quantity || 0) * (updated.unit_price || 0);
      return updated;
    }));
  };

  const removeItem = (key: string) => setOrderItems(orderItems.filter(i => i.key !== key));
  const totalAmount = orderItems.reduce((sum, i) => sum + i.amount, 0);

  const handleSave = async (complete: boolean) => {
    try {
      const values = await form.validateFields();
      if (orderItems.length === 0) { message.warning('Chưa có sản phẩm'); return; }
      
      const result = await db.execute(
        'INSERT INTO purchase_orders (order_number, supplier_id, order_date, total_amount, status) VALUES (?, ?, ?, ?, ?)',
        [values.order_number, values.supplier_id, values.order_date.format('YYYY-MM-DD'), totalAmount, complete ? 'COMPLETED' : 'DRAFT']
      );
      const orderId = result.lastInsertRowid;

      for (const item of orderItems) {
        await db.execute(
          'INSERT INTO purchase_order_items (order_id, product_id, quantity, unit, unit_price, amount) VALUES (?, ?, ?, ?, ?, ?)',
          [orderId, item.product_id, item.quantity, item.unit, item.unit_price, item.amount]
        );
        if (complete) {
          const lotNumber = `LOT-${values.order_number}-${item.product_id}`;
          await db.execute(
            'INSERT INTO inventory_lots (lot_number, product_id, warehouse_id, quantity_initial, quantity_remaining, unit_cost, received_date) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [lotNumber, item.product_id, values.warehouse_id, item.quantity, item.quantity, item.unit_price, values.order_date.format('YYYY-MM-DD')]
          );
        }
      }
      message.success(complete ? 'Đã hoàn thành đơn mua và nhập kho' : 'Đã lưu nháp');
      setModalVisible(false); loadData();
    } catch (error) { message.error('Lỗi lưu: ' + error); }
  };

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v || 0);

  const filteredOrders = searchText 
    ? orders.filter(o => o.order_number.toLowerCase().includes(searchText.toLowerCase()) || (o.supplier_name || '').toLowerCase().includes(searchText.toLowerCase()))
    : orders;

  const columns = [
    { title: 'Số đơn', dataIndex: 'order_number', width: 160 },
    { title: 'Ngày', dataIndex: 'order_date', width: 110, render: (v: string) => dayjs(v).format('DD/MM/YYYY') },
    { title: 'Nhà cung cấp', dataIndex: 'supplier_name' },
    { title: 'Tổng tiền', dataIndex: 'total_amount', width: 180, align: 'right' as const, render: (v: number) => <strong>{formatVND(v)}</strong> },
    { title: 'Trạng thái', dataIndex: 'status', width: 120, render: (v: string) => <Tag color={v === 'COMPLETED' ? 'green' : 'orange'}>{v === 'COMPLETED' ? 'Hoàn thành' : 'Nháp'}</Tag> }
  ];

  return (
    <div className="page-card">
      <div className="page-title">
        <ShoppingCartOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Đơn mua hàng ({filteredOrders.length})</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleNewOrder}>Tạo đơn mua</Button>
      </div>
      
      <Input placeholder="🔍 Tìm kiếm theo số đơn, NCC..." prefix={<SearchOutlined />} value={searchText} onChange={e => setSearchText(e.target.value)} style={{ marginBottom: 16, maxWidth: 400 }} allowClear />
      
      <Table columns={columns} dataSource={filteredOrders} rowKey="id" loading={loading} pagination={{ pageSize: 20, showSizeChanger: true }} size="small" />
      
      <Modal title="Tạo đơn mua hàng" open={modalVisible} onCancel={() => setModalVisible(false)} width={1000}
        footer={[
          <Button key="cancel" onClick={() => setModalVisible(false)}>Hủy</Button>,
          <Button key="draft" onClick={() => handleSave(false)} icon={<SaveOutlined />}>Lưu nháp</Button>,
          <Button key="complete" type="primary" onClick={() => handleSave(true)} icon={<SaveOutlined />}>Hoàn thành & Nhập kho</Button>
        ]}>
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={8}><Form.Item name="order_number" label="Số đơn"><input className="ant-input" disabled /></Form.Item></Col>
            <Col span={8}><Form.Item name="order_date" label="Ngày"><DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" /></Form.Item></Col>
            <Col span={8}><Form.Item name="supplier_id" label="Nhà cung cấp" rules={[{ required: true }]}>
              <Select placeholder="Chọn NCC" showSearch optionFilterProp="children">{suppliers.map(s => <Select.Option key={s.id} value={s.id}>{s.name}</Select.Option>)}</Select>
            </Form.Item></Col>
          </Row>
          <Form.Item name="warehouse_id" label="Kho nhập" rules={[{ required: true }]}>
            <Select>{warehouses.map(w => <Select.Option key={w.id} value={w.id}>{w.name}</Select.Option>)}</Select>
          </Form.Item>
        </Form>
        <Divider>Chi tiết sản phẩm</Divider>
        <Button icon={<PlusOutlined />} onClick={addItem} style={{ marginBottom: 16 }}>Thêm dòng</Button>
        <Table size="small" dataSource={orderItems} rowKey="key" pagination={false} scroll={{ y: 300 }}
          columns={[
            { title: 'Sản phẩm', dataIndex: 'product_id', width: 250, render: (_, r) => (
              <Select style={{ width: '100%' }} value={r.product_id || undefined} onChange={v => updateItem(r.key, 'product_id', v)} placeholder="Chọn SP" showSearch optionFilterProp="children">
                {products.map(p => <Select.Option key={p.id} value={p.id}>{p.code} - {p.name}</Select.Option>)}
              </Select>
            )},
            { title: 'SL', dataIndex: 'quantity', width: 100, render: (_, r) => <InputNumber min={0.01} value={r.quantity} onChange={v => updateItem(r.key, 'quantity', v)} style={{ width: '100%' }} /> },
            { title: 'ĐVT', dataIndex: 'unit', width: 70 },
            { title: 'Đơn giá', dataIndex: 'unit_price', width: 150, render: (_, r) => (
              <InputNumber min={0} max={999999999999} value={r.unit_price} onChange={v => updateItem(r.key, 'unit_price', v)} style={{ width: '100%' }} />
            )},
            { title: 'Thành tiền', dataIndex: 'amount', width: 180, align: 'right' as const, render: (v: number) => <strong style={{ color: '#1890ff' }}>{formatVND(v)}</strong> },
            { title: '', width: 50, render: (_, r) => <Button icon={<DeleteOutlined />} size="small" danger onClick={() => removeItem(r.key)} /> }
          ]}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} colSpan={4} align="right"><strong>Tổng cộng:</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={1} align="right"><strong style={{ color: '#cf1322', fontSize: 16 }}>{formatVND(totalAmount)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={2} />
            </Table.Summary.Row>
          )}
        />
      </Modal>
    </div>
  );
}

export default PurchasePage;
