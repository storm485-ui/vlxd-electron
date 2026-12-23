import { useEffect, useState } from 'react';
import { Card, Table, Button, Modal, Form, Input, InputNumber, message, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, UserOutlined } from '@ant-design/icons';
import { db } from '../database';

interface Customer {
  id: number;
  code: string;
  name: string;
  phone: string;
  address: string;
  opening_balance: number;
  current_balance?: number;
}

function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const data = await db.select<Customer>(`
        SELECT c.*,
          c.opening_balance + COALESCE((
            SELECT SUM(CASE WHEN transaction_type = 'RECEIVABLE' THEN amount ELSE -amount END)
            FROM cash_transactions WHERE customer_id = c.id
          ), 0) as current_balance
        FROM customers c WHERE c.is_active = 1 ORDER BY c.name
      `);
      setCustomers(data);
    } catch (error) {
      message.error('Lỗi tải dữ liệu: ' + error);
    } finally {
      setLoading(false);
    }
  }

  const handleAdd = () => { setEditing(null); form.resetFields(); setModalVisible(true); };
  const handleEdit = (record: Customer) => { setEditing(record); form.setFieldsValue(record); setModalVisible(true); };
  const handleDelete = async (id: number) => {
    await db.execute('UPDATE customers SET is_active = 0 WHERE id = ?', [id]);
    message.success('Đã xóa'); loadData();
  };

  const handleSave = async () => {
    const values = await form.validateFields();
    if (editing) {
      await db.execute('UPDATE customers SET code=?, name=?, phone=?, address=?, opening_balance=? WHERE id=?',
        [values.code, values.name, values.phone || '', values.address || '', values.opening_balance || 0, editing.id]);
    } else {
      await db.execute('INSERT INTO customers (code, name, phone, address, opening_balance) VALUES (?, ?, ?, ?, ?)',
        [values.code, values.name, values.phone || '', values.address || '', values.opening_balance || 0]);
    }
    message.success('Đã lưu'); setModalVisible(false); loadData();
  };

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v);

  const columns = [
    { title: 'Mã KH', dataIndex: 'code', width: 100 },
    { title: 'Tên khách hàng', dataIndex: 'name' },
    { title: 'Điện thoại', dataIndex: 'phone', width: 120 },
    { title: 'Địa chỉ', dataIndex: 'address' },
    { title: 'Công nợ', dataIndex: 'current_balance', width: 150, align: 'right' as const,
      render: (v: number) => <span style={{ color: v > 0 ? '#cf1322' : v < 0 ? '#3f8600' : 'inherit' }}>{formatVND(v || 0)}</span>
    },
    { title: 'Thao tác', key: 'actions', width: 100,
      render: (_: any, r: Customer) => (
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
        <UserOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Danh mục khách hàng</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>Thêm mới</Button>
      </div>
      <Table columns={columns} dataSource={customers} rowKey="id" loading={loading} pagination={{ pageSize: 20 }} size="small" />
      <Modal title={editing ? 'Sửa khách hàng' : 'Thêm khách hàng'} open={modalVisible} onOk={handleSave} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="Mã KH" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="name" label="Tên khách hàng" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="phone" label="Điện thoại"><Input /></Form.Item>
          <Form.Item name="address" label="Địa chỉ"><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="opening_balance" label="Công nợ đầu kỳ"><InputNumber style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default CustomersPage;
