import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, message, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, UserOutlined, SearchOutlined } from '@ant-design/icons';
import { db } from '../database';

interface Customer { id: number; code: string; name: string; phone: string; address: string; opening_balance: number; current_balance?: number; }

function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const data = await db.select<Customer>(`SELECT * FROM customers WHERE is_active = 1 ORDER BY name`);
      setCustomers(data);
    } catch (error) { message.error('Lỗi tải dữ liệu: ' + error); }
    finally { setLoading(false); }
  }

  const handleAdd = () => { setEditing(null); form.resetFields(); setModalVisible(true); };
  const handleEdit = (r: Customer) => { setEditing(r); form.setFieldsValue(r); setModalVisible(true); };
  const handleDelete = async (id: number) => { await db.execute('UPDATE customers SET is_active = 0 WHERE id = ?', [id]); message.success('Đã xóa'); loadData(); };

  const handleSave = async () => {
    const v = await form.validateFields();
    if (editing) {
      await db.execute('UPDATE customers SET code=?, name=?, phone=?, address=?, opening_balance=? WHERE id=?', [v.code, v.name, v.phone || '', v.address || '', v.opening_balance || 0, editing.id]);
    } else {
      await db.execute('INSERT INTO customers (code, name, phone, address, opening_balance, is_active) VALUES (?, ?, ?, ?, ?, 1)', [v.code, v.name, v.phone || '', v.address || '', v.opening_balance || 0]);
    }
    message.success('Đã lưu'); setModalVisible(false); loadData();
  };

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v || 0);
  
  const filteredData = searchText 
    ? customers.filter(c => c.code.toLowerCase().includes(searchText.toLowerCase()) || c.name.toLowerCase().includes(searchText.toLowerCase()) || (c.phone || '').includes(searchText))
    : customers;

  const columns = [
    { title: 'Mã KH', dataIndex: 'code', width: 120 },
    { title: 'Tên khách hàng', dataIndex: 'name' },
    { title: 'Điện thoại', dataIndex: 'phone', width: 130 },
    { title: 'Địa chỉ', dataIndex: 'address' },
    { title: 'Công nợ đầu kỳ', dataIndex: 'opening_balance', width: 150, align: 'right' as const, render: (v: number) => formatVND(v) },
    { title: '', key: 'actions', width: 100, render: (_: any, r: Customer) => (
      <Space>
        <Button icon={<EditOutlined />} size="small" onClick={() => handleEdit(r)} />
        <Popconfirm title="Xác nhận xóa?" onConfirm={() => handleDelete(r.id)}><Button icon={<DeleteOutlined />} size="small" danger /></Popconfirm>
      </Space>
    )}
  ];

  return (
    <div className="page-card">
      <div className="page-title">
        <UserOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Danh mục khách hàng ({filteredData.length})</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>Thêm mới</Button>
      </div>
      <Input placeholder="🔍 Tìm kiếm theo mã, tên, SĐT..." prefix={<SearchOutlined />} value={searchText} onChange={e => setSearchText(e.target.value)} style={{ marginBottom: 16, maxWidth: 400 }} allowClear />
      <Table columns={columns} dataSource={filteredData} rowKey="id" loading={loading} pagination={{ pageSize: 20, showSizeChanger: true }} size="small" />
      <Modal title={editing ? 'Sửa khách hàng' : 'Thêm khách hàng'} open={modalVisible} onOk={handleSave} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="Mã KH" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="name" label="Tên khách hàng" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="phone" label="Điện thoại"><Input /></Form.Item>
          <Form.Item name="address" label="Địa chỉ"><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="opening_balance" label="Công nợ đầu kỳ"><InputNumber style={{ width: '100%' }} formatter={v => formatVND(Number(v))} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default CustomersPage;
