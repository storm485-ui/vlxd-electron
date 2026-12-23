import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Select, DatePicker, InputNumber, message, Tag, Divider, Row, Col, Input } from 'antd';
import { PlusOutlined, DeleteOutlined, SaveOutlined, ShoppingOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { db, generateDocNumber } from '../database';

interface Customer { id: number; code: string; name: string; }
interface Product { id: number; code: string; name: string; base_unit: string; default_price: number; }
interface InventoryLot { id: number; lot_number: string; product_id: number; quantity_remaining: number; unit_cost: number; }
interface OrderItem { key: string; product_id: number; product_name?: string; lot_id?: number; quantity: number; unit: string; unit_price: number; unit_cost: number; amount: number; }
interface SalesOrder { id: number; order_number: string; customer_id: number; customer_name?: string; order_date: string; total_amount: number; profit: number; status: string; }

function SalesPage() {
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [lots, setLots] = useState<InventoryLot[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [ordersData, customersData, productsData, lotsData] = await Promise.all([
        db.select<SalesOrder>(`SELECT so.*, c.name as customer_name FROM sales_orders so LEFT JOIN customers c ON so.customer_id = c.id ORDER BY so.order_date DESC LIMIT 100`),
        db.select<Customer>('SELECT id, code, name FROM customers WHERE is_active = 1'),
        db.select<Product>('SELECT id, code, name, base_unit, default_price FROM products WHERE is_active = 1'),
        db.select<InventoryLot>('SELECT * FROM inventory_lots WHERE quantity_remaining > 0')
      ]);
      setOrders(ordersData); setCustomers(customersData); setProducts(productsData); setLots(lotsData);
    } catch (error) { message.error('Lỗi tải dữ liệu: ' + error); }
    finally { setLoading(false); }
  }

  const handleNewOrder = async () => {
    const orderNumber = await generateDocNumber('PB');
    form.resetFields();
    form.setFieldsValue({ order_number: orderNumber, order_date: dayjs() });
    setOrderItems([]);
    setModalVisible(true);
  };

  const addItem = () => {
    setOrderItems([...orderItems, { key: Date.now().toString(), product_id: 0, quantity: 1, unit: '', unit_price: 0, unit_cost: 0, amount: 0 }]);
  };

  const updateItem = (key: string, field: string, value: any) => {
    setOrderItems(orderItems.map(item => {
      if (item.key !== key) return item;
      const updated = { ...item, [field]: value || 0 };
      if (field === 'product_id') {
        const p = products.find(p => p.id === value);
        if (p) { updated.unit = p.base_unit; updated.product_name = p.name; updated.unit_price = p.default_price || 0; }
      }
      if (field === 'lot_id') {
        const lot = lots.find(l => l.id === value);
        if (lot) updated.unit_cost = lot.unit_cost;
      }
      updated.amount = (updated.quantity || 0) * (updated.unit_price || 0);
      return updated;
    }));
  };

  const removeItem = (key: string) => setOrderItems(orderItems.filter(i => i.key !== key));
  const totalAmount = orderItems.reduce((sum, i) => sum + i.amount, 0);
  const totalCost = orderItems.reduce((sum, i) => sum + ((i.quantity || 0) * (i.unit_cost || 0)), 0);

  const handleSave = async (complete: boolean) => {
    try {
      const values = await form.validateFields();
      if (orderItems.length === 0) { message.warning('Chưa có sản phẩm'); return; }
      
      if (complete) {
        for (const item of orderItems) {
          if (!item.lot_id) { message.error('Vui lòng chọn lô hàng cho tất cả sản phẩm'); return; }
          const lot = lots.find(l => l.id === item.lot_id);
          if (!lot || lot.quantity_remaining < item.quantity) { message.error(`Không đủ tồn kho cho ${item.product_name}`); return; }
        }
      }

      const result = await db.execute(
        'INSERT INTO sales_orders (order_number, customer_id, order_date, total_amount, total_cost, profit, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [values.order_number, values.customer_id, values.order_date.format('YYYY-MM-DD'), totalAmount, totalCost, totalAmount - totalCost, complete ? 'COMPLETED' : 'DRAFT']
      );
      const orderId = result.lastInsertRowid;

      for (const item of orderItems) {
        await db.execute(
          'INSERT INTO sales_order_items (order_id, product_id, lot_id, quantity, unit, unit_price, unit_cost, amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [orderId, item.product_id, item.lot_id || null, item.quantity, item.unit, item.unit_price, item.unit_cost, item.amount]
        );
        if (complete && item.lot_id) {
          await db.execute('UPDATE inventory_lots SET quantity_remaining = quantity_remaining - ? WHERE id = ?', [item.quantity, item.lot_id]);
        }
      }
      message.success(complete ? 'Đã hoàn thành đơn bán và trừ kho' : 'Đã lưu nháp');
      setModalVisible(false); loadData();
    } catch (error) { message.error('Lỗi lưu: ' + error); }
  };

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v || 0);
  const getProductLots = (productId: number) => lots.filter(l => l.product_id === productId && l.quantity_remaining > 0);

  const filteredOrders = searchText 
    ? orders.filter(o => o.order_number.toLowerCase().includes(searchText.toLowerCase()) || (o.customer_name || '').toLowerCase().includes(searchText.toLowerCase()))
    : orders;

  const columns = [
    { title: 'Số đơn', dataIndex: 'order_number', width: 160 },
    { title: 'Ngày', dataIndex: 'order_date', width: 110, render: (v: string) => dayjs(v).format('DD/MM/YYYY') },
    { title: 'Khách hàng', dataIndex: 'customer_name' },
    { title: 'Tổng tiền', dataIndex: 'total_amount', width: 180, align: 'right' as const, render: (v: number) => <strong>{formatVND(v)}</strong> },
    { title: 'Lợi nhuận', dataIndex: 'profit', width: 150, align: 'right' as const, render: (v: number) => <span style={{ color: v >= 0 ? '#3f8600' : '#cf1322', fontWeight: 'bold' }}>{formatVND(v)}</span> },
    { title: 'Trạng thái', dataIndex: 'status', width: 120, render: (v: string) => <Tag color={v === 'COMPLETED' ? 'green' : 'orange'}>{v === 'COMPLETED' ? 'Hoàn thành' : 'Nháp'}</Tag> }
  ];

  return (
    <div className="page-card">
      <div className="page-title">
        <ShoppingOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Đơn bán hàng ({filteredOrders.length})</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleNewOrder}>Tạo đơn bán</Button>
      </div>
      
      <Input placeholder="🔍 Tìm kiếm theo số đơn, khách hàng..." prefix={<SearchOutlined />} value={searchText} onChange={e => setSearchText(e.target.value)} style={{ marginBottom: 16, maxWidth: 400 }} allowClear />
      
      <Table columns={columns} dataSource={filteredOrders} rowKey="id" loading={loading} pagination={{ pageSize: 20, showSizeChanger: true }} size="small" />
      
      <Modal title="Tạo đơn bán hàng" open={modalVisible} onCancel={() => setModalVisible(false)} width={1100}
        footer={[
          <Button key="cancel" onClick={() => setModalVisible(false)}>Hủy</Button>,
          <Button key="draft" onClick={() => handleSave(false)} icon={<SaveOutlined />}>Lưu nháp</Button>,
          <Button key="complete" type="primary" onClick={() => handleSave(true)} icon={<SaveOutlined />}>Hoàn thành & Xuất kho</Button>
        ]}>
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={8}><Form.Item name="order_number" label="Số đơn"><input className="ant-input" disabled /></Form.Item></Col>
            <Col span={8}><Form.Item name="order_date" label="Ngày"><DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" /></Form.Item></Col>
            <Col span={8}><Form.Item name="customer_id" label="Khách hàng" rules={[{ required: true }]}>
              <Select placeholder="Chọn KH" showSearch optionFilterProp="children">{customers.map(c => <Select.Option key={c.id} value={c.id}>{c.name}</Select.Option>)}</Select>
            </Form.Item></Col>
          </Row>
        </Form>
        <Divider>Chi tiết sản phẩm</Divider>
        <Button icon={<PlusOutlined />} onClick={addItem} style={{ marginBottom: 16 }}>Thêm dòng</Button>
        <Table size="small" dataSource={orderItems} rowKey="key" pagination={false} scroll={{ y: 300 }}
          columns={[
            { title: 'Sản phẩm', dataIndex: 'product_id', width: 200, render: (_, r) => (
              <Select style={{ width: '100%' }} value={r.product_id || undefined} onChange={v => updateItem(r.key, 'product_id', v)} placeholder="Chọn SP" showSearch optionFilterProp="children">
                {products.map(p => <Select.Option key={p.id} value={p.id}>{p.code} - {p.name}</Select.Option>)}
              </Select>
            )},
            { title: 'Lô hàng', dataIndex: 'lot_id', width: 180, render: (_, r) => (
              <Select style={{ width: '100%' }} value={r.lot_id} onChange={v => updateItem(r.key, 'lot_id', v)} placeholder="Chọn lô" disabled={!r.product_id}>
                {getProductLots(r.product_id).map(l => <Select.Option key={l.id} value={l.id}>{l.lot_number} (còn {l.quantity_remaining})</Select.Option>)}
              </Select>
            )},
            { title: 'SL', dataIndex: 'quantity', width: 90, render: (_, r) => <InputNumber min={0.01} value={r.quantity} onChange={v => updateItem(r.key, 'quantity', v)} style={{ width: '100%' }} /> },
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

export default SalesPage;
