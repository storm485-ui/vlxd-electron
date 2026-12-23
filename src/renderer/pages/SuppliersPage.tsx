import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, message, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, TeamOutlined, SearchOutlined } from '@ant-design/icons';
import { db } from '../database';

interface Supplier { id: number; code: string; name: string; phone: string; address: string; opening_balance: number; }

function SuppliersPage() {
  const [data, setData] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const result = await db.select<Supplier>('SELECT * FROM suppliers WHERE is_active = 1 ORDER BY name');
      setData(result);
    } catch (error) { message.error('Lỗi tải dữ liệu: ' + error); }
    finally { setLoading(false); }
  }

  const handleAdd = () => { setEditing(null); form.resetFields(); setModalVisible(true); };
  const handleEdit = (r: Supplier) => { setEditing(r); form.setFieldsValue(r); setModalVisible(true); };
  const handleDelete = async (id: number) => { await db.execute('UPDATE suppliers SET is_active = 0 WHERE id = ?', [id]); message.success('Đã xóa'); loadData(); };

  const handleSave = async () => {
    const v = await form.validateFields();
    if (editing) {
      await db.execute('UPDATE suppliers SET code=?, name=?, phone=?, address=?, opening_balance=? WHERE id=?', [v.code, v.name, v.phone || '', v.address || '', v.opening_balance || 0, editing.id]);
    } else {
      await db.execute('INSERT INTO suppliers (code, name, phone, address, opening_balance, is_active) VALUES (?, ?, ?, ?, ?, 1)', [v.code, v.name, v.phone || '', v.address || '', v.opening_balance || 0]);
    }
    message.success('Đã lưu'); setModalVisible(false); loadData();
  };

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v || 0);
  
  const filteredData = searchText 
    ? data.filter(s => s.code.toLowerCase().includes(searchText.toLowerCase()) || s.name.toLowerCase().includes(searchText.toLowerCase()) || (s.phone || '').includes(searchText))
    : data;

  const columns = [
    { title: 'Mã NCC', dataIndex: 'code', width: 120 },
    { title: 'Tên nhà cung cấp', dataIndex: 'name' },
    { title: 'Điện thoại', dataIndex: 'phone', width: 130 },
    { title: 'Địa chỉ', dataIndex: 'address' },
    { title: 'Công nợ đầu kỳ', dataIndex: 'opening_balance', width: 150, align: 'right' as const, render: (v: number) => formatVND(v) },
    { title: '', key: 'actions', width: 100, render: (_: any, r: Supplier) => (
      <Space>
        <Button icon={<EditOutlined />} size="small" onClick={() => handleEdit(r)} />
        <Popconfirm title="Xác nhận xóa?" onConfirm={() => handleDelete(r.id)}><Button icon={<DeleteOutlined />} size="small" danger /></Popconfirm>
      </Space>
    )}
  ];

  return (
    <div className="page-card">
      <div className="page-title">
        <TeamOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Danh mục nhà cung cấp ({filteredData.length})</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>Thêm mới</Button>
      </div>
      <Input placeholder="🔍 Tìm kiếm theo mã, tên, SĐT..." prefix={<SearchOutlined />} value={searchText} onChange={e => setSearchText(e.target.value)} style={{ marginBottom: 16, maxWidth: 400 }} allowClear />
      <Table columns={columns} dataSource={filteredData} rowKey="id" loading={loading} pagination={{ pageSize: 20, showSizeChanger: true }} size="small" />
      <Modal title={editing ? 'Sửa NCC' : 'Thêm NCC'} open={modalVisible} onOk={handleSave} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="Mã NCC" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="name" label="Tên NCC" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="phone" label="Điện thoại"><Input /></Form.Item>
          <Form.Item name="address" label="Địa chỉ"><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="opening_balance" label="Công nợ đầu kỳ"><InputNumber style={{ width: '100%' }} formatter={v => formatVND(Number(v))} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default SuppliersPage;
