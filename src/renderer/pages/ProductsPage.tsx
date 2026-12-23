import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Select, InputNumber, message, Tag, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, AppstoreOutlined, SearchOutlined } from '@ant-design/icons';
import { db } from '../database';

interface Product { id: number; code: string; name: string; group_id: number; group_name?: string; base_unit: string; default_price: number; stock_quantity?: number; stock_value?: number; }
interface ProductGroup { id: number; code: string; name: string; }

function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [productsData, groupsData] = await Promise.all([
        db.select<Product>(`
          SELECT p.*, g.name as group_name,
            COALESCE(SUM(l.quantity_remaining), 0) as stock_quantity,
            COALESCE(SUM(l.quantity_remaining * l.unit_cost), 0) as stock_value
          FROM products p
          LEFT JOIN product_groups g ON p.group_id = g.id
          LEFT JOIN inventory_lots l ON p.id = l.product_id
          WHERE p.is_active = 1
          GROUP BY p.id ORDER BY p.code
        `),
        db.select<ProductGroup>('SELECT * FROM product_groups ORDER BY name')
      ]);
      setProducts(productsData); setGroups(groupsData);
    } catch (error) { message.error('Lỗi tải dữ liệu: ' + error); }
    finally { setLoading(false); }
  }

  const handleAdd = () => { setEditingProduct(null); form.resetFields(); setModalVisible(true); };
  const handleEdit = (p: Product) => { setEditingProduct(p); form.setFieldsValue(p); setModalVisible(true); };
  const handleDelete = async (id: number) => { await db.execute('UPDATE products SET is_active = 0 WHERE id = ?', [id]); message.success('Đã xóa'); loadData(); };

  const handleSave = async () => {
    const v = await form.validateFields();
    if (editingProduct) {
      await db.execute('UPDATE products SET code=?, name=?, group_id=?, base_unit=?, default_price=? WHERE id=?', [v.code, v.name, v.group_id, v.base_unit, v.default_price || 0, editingProduct.id]);
    } else {
      await db.execute('INSERT INTO products (code, name, group_id, base_unit, default_price, is_active) VALUES (?, ?, ?, ?, ?, 1)', [v.code, v.name, v.group_id, v.base_unit, v.default_price || 0]);
    }
    message.success('Đã lưu'); setModalVisible(false); loadData();
  };

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v || 0);
  
  const filteredData = searchText 
    ? products.filter(p => p.code.toLowerCase().includes(searchText.toLowerCase()) || p.name.toLowerCase().includes(searchText.toLowerCase()) || (p.group_name || '').toLowerCase().includes(searchText.toLowerCase()))
    : products;

  const columns = [
    { title: 'Mã SP', dataIndex: 'code', width: 120 },
    { title: 'Tên sản phẩm', dataIndex: 'name' },
    { title: 'Nhóm hàng', dataIndex: 'group_name', width: 150, render: (t: string) => t ? <Tag color="blue">{t}</Tag> : '-' },
    { title: 'ĐVT', dataIndex: 'base_unit', width: 80 },
    { title: 'Giá bán', dataIndex: 'default_price', width: 150, align: 'right' as const, render: (v: number) => formatVND(v) },
    { title: 'Tồn kho', dataIndex: 'stock_quantity', width: 100, align: 'right' as const, render: (v: number) => formatVND(v) },
    { title: 'Giá trị tồn', dataIndex: 'stock_value', width: 180, align: 'right' as const, render: (v: number) => <strong>{formatVND(v)}</strong> },
    { title: '', key: 'actions', width: 100, render: (_: any, r: Product) => (
      <Space>
        <Button icon={<EditOutlined />} size="small" onClick={() => handleEdit(r)} />
        <Popconfirm title="Xác nhận xóa?" onConfirm={() => handleDelete(r.id)}><Button icon={<DeleteOutlined />} size="small" danger /></Popconfirm>
      </Space>
    )}
  ];

  return (
    <div className="page-card">
      <div className="page-title">
        <AppstoreOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Danh mục hàng hóa ({filteredData.length})</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>Thêm mới</Button>
      </div>

      <Input placeholder="🔍 Tìm kiếm theo mã, tên, nhóm hàng..." prefix={<SearchOutlined />} value={searchText} onChange={e => setSearchText(e.target.value)} style={{ marginBottom: 16, maxWidth: 400 }} allowClear />
      
      <Table columns={columns} dataSource={filteredData} rowKey="id" loading={loading} pagination={{ pageSize: 20, showSizeChanger: true }} size="small" />

      <Modal title={editingProduct ? 'Sửa sản phẩm' : 'Thêm sản phẩm mới'} open={modalVisible} onOk={handleSave} onCancel={() => setModalVisible(false)} width={600}>
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="Mã sản phẩm" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="name" label="Tên sản phẩm" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="group_id" label="Nhóm hàng">
            <Select allowClear placeholder="Chọn nhóm" showSearch optionFilterProp="children">
              {groups.map(g => <Select.Option key={g.id} value={g.id}>{g.name}</Select.Option>)}
            </Select>
          </Form.Item>
          <Form.Item name="base_unit" label="Đơn vị tính" rules={[{ required: true }]}><Input placeholder="Cái, Chai, Kg..." /></Form.Item>
          <Form.Item name="default_price" label="Giá bán mặc định"><InputNumber style={{ width: '100%' }} min={0} max={999999999999} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default ProductsPage;
