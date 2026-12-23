import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, message, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, CarOutlined } from '@ant-design/icons';
import { db } from '../database';

interface Carrier { id: number; code: string; name: string; phone: string; opening_balance: number; }

function CarriersPage() {
  const [data, setData] = useState<Carrier[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Carrier | null>(null);
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const result = await db.select<Carrier>('SELECT * FROM carriers WHERE is_active = 1 ORDER BY name');
      setData(result);
    } catch (error) { message.error('Lỗi tải dữ liệu: ' + error); }
    finally { setLoading(false); }
  }

  const handleAdd = () => { setEditing(null); form.resetFields(); setModalVisible(true); };
  const handleEdit = (r: Carrier) => { setEditing(r); form.setFieldsValue(r); setModalVisible(true); };
  const handleDelete = async (id: number) => {
    await db.execute('UPDATE carriers SET is_active = 0 WHERE id = ?', [id]);
    message.success('Đã xóa'); loadData();
  };

  const handleSave = async () => {
    const v = await form.validateFields();
    if (editing) {
      await db.execute('UPDATE carriers SET code=?, name=?, phone=?, opening_balance=? WHERE id=?',
        [v.code, v.name, v.phone || '', v.opening_balance || 0, editing.id]);
    } else {
      await db.execute('INSERT INTO carriers (code, name, phone, opening_balance) VALUES (?, ?, ?, ?)',
        [v.code, v.name, v.phone || '', v.opening_balance || 0]);
    }
    message.success('Đã lưu'); setModalVisible(false); loadData();
  };

  const columns = [
    { title: 'Mã', dataIndex: 'code', width: 100 },
    { title: 'Tên nhà vận chuyển', dataIndex: 'name' },
    { title: 'Điện thoại', dataIndex: 'phone', width: 150 },
    { title: 'Công nợ', dataIndex: 'opening_balance', width: 150, align: 'right' as const,
      render: (v: number) => new Intl.NumberFormat('vi-VN').format(v || 0)
    },
    { title: 'Thao tác', key: 'actions', width: 100,
      render: (_: any, r: Carrier) => (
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
        <CarOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Danh mục nhà vận chuyển</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>Thêm mới</Button>
      </div>
      <Table columns={columns} dataSource={data} rowKey="id" loading={loading} pagination={{ pageSize: 20 }} size="small" />
      <Modal title={editing ? 'Sửa NVC' : 'Thêm NVC'} open={modalVisible} onOk={handleSave} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="Mã NVC" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="name" label="Tên NVC" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="phone" label="Điện thoại"><Input /></Form.Item>
          <Form.Item name="opening_balance" label="Công nợ đầu kỳ"><InputNumber style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default CarriersPage;
