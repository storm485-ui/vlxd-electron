import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, message, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, TeamOutlined } from '@ant-design/icons';
import { db } from '../database';

interface Supplier {
  id: number;
  code: string;
  name: string;
  phone: string;
  address: string;
  opening_balance: number;
  current_balance?: number;
}

function SuppliersPage() {
  const [data, setData] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const result = await db.select<Supplier>(`
        SELECT s.*, s.opening_balance + COALESCE((
          SELECT SUM(CASE WHEN transaction_type = 'PAYABLE' THEN amount ELSE -amount END)
          FROM cash_transactions WHERE supplier_id = s.id
        ), 0) as current_balance
        FROM suppliers s WHERE s.is_active = 1 ORDER BY s.name
      `);
      setData(result);
    } catch (error) {
      message.error('Lỗi tải dữ liệu: ' + error);
    } finally {
      setLoading(false);
    }
  }

  const handleAdd = () => { setEditing(null); form.resetFields(); setModalVisible(true); };
  const handleEdit = (r: Supplier) => { setEditing(r); form.setFieldsValue(r); setModalVisible(true); };
  const handleDelete = async (id: number) => {
    await db.execute('UPDATE suppliers SET is_active = 0 WHERE id = ?', [id]);
    message.success('Đã xóa'); loadData();
  };

  const handleSave = async () => {
    const v = await form.validateFields();
    if (editing) {
      await db.execute('UPDATE suppliers SET code=?, name=?, phone=?, address=?, opening_balance=? WHERE id=?',
        [v.code, v.name, v.phone || '', v.address || '', v.opening_balance || 0, editing.id]);
    } else {
      await db.execute('INSERT INTO suppliers (code, name, phone, address, opening_balance) VALUES (?, ?, ?, ?, ?)',
        [v.code, v.name, v.phone || '', v.address || '', v.opening_balance || 0]);
    }
    message.success('Đã lưu'); setModalVisible(false); loadData();
  };

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v);

  const columns = [
    { title: 'Mã NCC', dataIndex: 'code', width: 100 },
    { title: 'Tên nhà cung cấp', dataIndex: 'name' },
    { title: 'Điện thoại', dataIndex: 'phone', width: 120 },
    { title: 'Địa chỉ', dataIndex: 'address' },
    { title: 'Công nợ', dataIndex: 'current_balance', width: 150, align: 'right' as const,
      render: (v: number) => <span style={{ color: v > 0 ? '#cf1322' : v < 0 ? '#3f8600' : 'inherit' }}>{formatVND(v || 0)}</span>
    },
    { title: 'Thao tác', key: 'actions', width: 100,
      render: (_: any, r: Supplier) => (
        <Space>
          <Button icon={<EditOutlined />} size="small" onClick={() => handleEdit(r)} />
          <Popconfirm title="Xác nhận xóa?" onConfirm={() => handleDelete(r.id)}>
            <Button icon={<DeleteOutlined />} size="small" danger />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div className="page-card">
      <div className="page-title">
        <TeamOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Danh mục nhà cung cấp</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>Thêm mới</Button>
      </div>
      <Table columns={columns} dataSource={data} rowKey="id" loading={loading} pagination={{ pageSize: 20 }} size="small" />
      <Modal title={editing ? 'Sửa NCC' : 'Thêm NCC'} open={modalVisible} onOk={handleSave} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="Mã NCC" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="name" label="Tên NCC" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="phone" label="Điện thoại"><Input /></Form.Item>
          <Form.Item name="address" label="Địa chỉ"><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="opening_balance" label="Công nợ đầu kỳ"><InputNumber style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default SuppliersPage;
