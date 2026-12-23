import { useEffect, useState } from 'react';
import { Card, Table, Button, Modal, Form, Input, Select, InputNumber, message, Tag, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, AppstoreOutlined } from '@ant-design/icons';
import { db } from '../database';

interface Product {
  id: number;
  code: string;
  name: string;
  group_id: number;
  group_name?: string;
  base_unit: string;
  default_price: number;
  stock_quantity?: number;
  stock_value?: number;
  is_active: number;
}

interface ProductGroup {
  id: number;
  code: string;
  name: string;
}

function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form] = Form.useForm();

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const productsData = await db.select<Product>(`
        SELECT p.*, g.name as group_name,
          COALESCE(SUM(l.quantity_remaining), 0) as stock_quantity,
          COALESCE(SUM(l.quantity_remaining * l.unit_cost), 0) as stock_value
        FROM products p
        LEFT JOIN product_groups g ON p.group_id = g.id
        LEFT JOIN inventory_lots l ON p.id = l.product_id
        WHERE p.is_active = 1
        GROUP BY p.id
        ORDER BY p.code
      `);
      setProducts(productsData);

      const groupsData = await db.select<ProductGroup>('SELECT * FROM product_groups ORDER BY name');
      setGroups(groupsData);
    } catch (error) {
      message.error('Lỗi tải dữ liệu: ' + error);
    } finally {
      setLoading(false);
    }
  }

  const handleAdd = () => {
    setEditingProduct(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
    form.setFieldsValue(product);
    setModalVisible(true);
  };

  const handleDelete = async (id: number) => {
    try {
      await db.execute('UPDATE products SET is_active = 0 WHERE id = ?', [id]);
      message.success('Đã xóa sản phẩm');
      loadData();
    } catch (error) {
      message.error('Lỗi xóa: ' + error);
    }
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      
      if (editingProduct) {
        await db.execute(
          `UPDATE products SET code = ?, name = ?, group_id = ?, base_unit = ?, default_price = ? WHERE id = ?`,
          [values.code, values.name, values.group_id, values.base_unit, values.default_price || 0, editingProduct.id]
        );
        message.success('Đã cập nhật sản phẩm');
      } else {
        await db.execute(
          `INSERT INTO products (code, name, group_id, base_unit, default_price) VALUES (?, ?, ?, ?, ?)`,
          [values.code, values.name, values.group_id, values.base_unit, values.default_price || 0]
        );
        message.success('Đã thêm sản phẩm mới');
      }
      
      setModalVisible(false);
      loadData();
    } catch (error) {
      message.error('Lỗi lưu: ' + error);
    }
  };

  const formatVND = (value: number) => new Intl.NumberFormat('vi-VN').format(value);

  const columns = [
    { title: 'Mã SP', dataIndex: 'code', key: 'code', width: 120 },
    { title: 'Tên sản phẩm', dataIndex: 'name', key: 'name' },
    { 
      title: 'Nhóm hàng', 
      dataIndex: 'group_name', 
      key: 'group_name',
      render: (text: string) => text ? <Tag color="blue">{text}</Tag> : '-'
    },
    { title: 'ĐVT', dataIndex: 'base_unit', key: 'base_unit', width: 80 },
    { 
      title: 'Tồn kho', 
      dataIndex: 'stock_quantity', 
      key: 'stock_quantity', 
      width: 100,
      align: 'right' as const,
      render: (val: number) => formatVND(val || 0)
    },
    { 
      title: 'Giá trị tồn', 
      dataIndex: 'stock_value', 
      key: 'stock_value', 
      width: 150,
      align: 'right' as const,
      render: (val: number) => formatVND(val || 0)
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 120,
      render: (_: any, record: Product) => (
        <Space>
          <Button icon={<EditOutlined />} size="small" onClick={() => handleEdit(record)} />
          <Popconfirm title="Xác nhận xóa?" onConfirm={() => handleDelete(record.id)}>
            <Button icon={<DeleteOutlined />} size="small" danger />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div className="page-card">
      <div className="page-title">
        <AppstoreOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Danh mục hàng hóa</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
          Thêm mới
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={products}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 20, showSizeChanger: true }}
        size="small"
      />

      <Modal
        title={editingProduct ? 'Sửa sản phẩm' : 'Thêm sản phẩm mới'}
        open={modalVisible}
        onOk={handleSave}
        onCancel={() => setModalVisible(false)}
        width={600}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="Mã sản phẩm" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="name" label="Tên sản phẩm" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="group_id" label="Nhóm hàng">
            <Select allowClear placeholder="Chọn nhóm">
              {groups.map(g => <Select.Option key={g.id} value={g.id}>{g.name}</Select.Option>)}
            </Select>
          </Form.Item>
          <Form.Item name="base_unit" label="Đơn vị tính" rules={[{ required: true }]}>
            <Input placeholder="Cái, Chai, Kg..." />
          </Form.Item>
          <Form.Item name="default_price" label="Giá bán mặc định">
            <InputNumber style={{ width: '100%' }} formatter={v => formatVND(Number(v))} min={0} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default ProductsPage;
