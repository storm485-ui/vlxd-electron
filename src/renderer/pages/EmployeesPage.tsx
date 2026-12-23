import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, message, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, IdcardOutlined } from '@ant-design/icons';
import { db } from '../database';

interface Employee { id: number; code: string; name: string; phone: string; position: string; }

function EmployeesPage() {
  const [data, setData] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const result = await db.select<Employee>('SELECT * FROM employees WHERE is_active = 1 ORDER BY name');
      setData(result);
    } catch (error) { message.error('Lỗi tải dữ liệu: ' + error); }
    finally { setLoading(false); }
  }

  const handleAdd = () => { setEditing(null); form.resetFields(); setModalVisible(true); };
  const handleEdit = (r: Employee) => { setEditing(r); form.setFieldsValue(r); setModalVisible(true); };
  const handleDelete = async (id: number) => {
    await db.execute('UPDATE employees SET is_active = 0 WHERE id = ?', [id]);
    message.success('Đã xóa'); loadData();
  };

  const handleSave = async () => {
    const v = await form.validateFields();
    if (editing) {
      await db.execute('UPDATE employees SET code=?, name=?, phone=?, position=? WHERE id=?',
        [v.code, v.name, v.phone || '', v.position || '', editing.id]);
    } else {
      await db.execute('INSERT INTO employees (code, name, phone, position) VALUES (?, ?, ?, ?)',
        [v.code, v.name, v.phone || '', v.position || '']);
    }
    message.success('Đã lưu'); setModalVisible(false); loadData();
  };

  const columns = [
    { title: 'Mã NV', dataIndex: 'code', width: 100 },
    { title: 'Tên nhân viên', dataIndex: 'name' },
    { title: 'Điện thoại', dataIndex: 'phone', width: 150 },
    { title: 'Chức vụ', dataIndex: 'position', width: 150 },
    { title: 'Thao tác', key: 'actions', width: 100,
      render: (_: any, r: Employee) => (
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
        <IdcardOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Danh mục nhân viên</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>Thêm mới</Button>
      </div>
      <Table columns={columns} dataSource={data} rowKey="id" loading={loading} pagination={{ pageSize: 20 }} size="small" />
      <Modal title={editing ? 'Sửa NV' : 'Thêm NV'} open={modalVisible} onOk={handleSave} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="Mã NV" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="name" label="Tên NV" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="phone" label="Điện thoại"><Input /></Form.Item>
          <Form.Item name="position" label="Chức vụ"><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default EmployeesPage;
