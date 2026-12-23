import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Select, DatePicker, InputNumber, Input, message, Tag, Card, Row, Col, Statistic } from 'antd';
import { PlusOutlined, WalletOutlined, ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { db, generateDocNumber } from '../database';

interface Transaction { id: number; transaction_number: string; transaction_type: string; transaction_date: string; amount: number; description: string; customer_name?: string; supplier_name?: string; }
interface Customer { id: number; name: string; }
interface Supplier { id: number; name: string; }

function CashPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [transactionType, setTransactionType] = useState<'RECEIPT' | 'PAYMENT'>('RECEIPT');
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [transData, customersData, suppliersData] = await Promise.all([
        db.select<Transaction>(`
          SELECT t.*, c.name as customer_name, s.name as supplier_name 
          FROM cash_transactions t 
          LEFT JOIN customers c ON t.customer_id = c.id 
          LEFT JOIN suppliers s ON t.supplier_id = s.id 
          ORDER BY t.transaction_date DESC, t.id DESC LIMIT 100
        `),
        db.select<Customer>('SELECT id, name FROM customers WHERE is_active = 1'),
        db.select<Supplier>('SELECT id, name FROM suppliers WHERE is_active = 1')
      ]);
      setTransactions(transData); setCustomers(customersData); setSuppliers(suppliersData);
    } catch (error) { message.error('Lỗi tải dữ liệu: ' + error); }
    finally { setLoading(false); }
  }

  const openModal = async (type: 'RECEIPT' | 'PAYMENT') => {
    setTransactionType(type);
    const number = await generateDocNumber(type === 'RECEIPT' ? 'PT' : 'PC');
    form.resetFields();
    form.setFieldsValue({ transaction_number: number, transaction_date: dayjs() });
    setModalVisible(true);
  };

  const handleSave = async () => {
    try {
      const v = await form.validateFields();
      await db.execute(
        'INSERT INTO cash_transactions (transaction_number, transaction_type, transaction_date, amount, customer_id, supplier_id, description) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [v.transaction_number, transactionType, v.transaction_date.format('YYYY-MM-DD'), v.amount,
         transactionType === 'RECEIPT' ? v.customer_id : null, transactionType === 'PAYMENT' ? v.supplier_id : null, v.description || '']
      );
      message.success('Đã lưu phiếu'); setModalVisible(false); loadData();
    } catch (error) { message.error('Lỗi lưu: ' + error); }
  };

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v);
  const totalReceipt = transactions.filter(t => t.transaction_type === 'RECEIPT').reduce((s, t) => s + t.amount, 0);
  const totalPayment = transactions.filter(t => t.transaction_type === 'PAYMENT').reduce((s, t) => s + t.amount, 0);

  const columns = [
    { title: 'Số phiếu', dataIndex: 'transaction_number', width: 150 },
    { title: 'Ngày', dataIndex: 'transaction_date', width: 120, render: (v: string) => dayjs(v).format('DD/MM/YYYY') },
    { title: 'Loại', dataIndex: 'transaction_type', width: 100,
      render: (v: string) => <Tag color={v === 'RECEIPT' ? 'green' : 'red'}>{v === 'RECEIPT' ? 'Thu' : 'Chi'}</Tag> },
    { title: 'Số tiền', dataIndex: 'amount', width: 150, align: 'right' as const, render: (v: number) => formatVND(v) },
    { title: 'Đối tượng', key: 'partner', render: (_: any, r: Transaction) => r.customer_name || r.supplier_name || '-' },
    { title: 'Diễn giải', dataIndex: 'description' }
  ];

  return (
    <div className="page-card">
      <div className="page-title">
        <WalletOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Quỹ tiền</h2>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<ArrowDownOutlined />} onClick={() => openModal('RECEIPT')} style={{ marginRight: 8, background: '#52c41a' }}>Phiếu thu</Button>
        <Button type="primary" danger icon={<ArrowUpOutlined />} onClick={() => openModal('PAYMENT')}>Phiếu chi</Button>
      </div>

      <Row gutter={24} style={{ marginBottom: 24 }}>
        <Col span={8}><Card><Statistic title="Tổng thu" value={totalReceipt} formatter={(v) => formatVND(Number(v))} valueStyle={{ color: '#3f8600' }} prefix={<ArrowDownOutlined />} /></Card></Col>
        <Col span={8}><Card><Statistic title="Tổng chi" value={totalPayment} formatter={(v) => formatVND(Number(v))} valueStyle={{ color: '#cf1322' }} prefix={<ArrowUpOutlined />} /></Card></Col>
        <Col span={8}><Card><Statistic title="Tồn quỹ" value={totalReceipt - totalPayment} formatter={(v) => formatVND(Number(v))} valueStyle={{ color: '#1890ff' }} /></Card></Col>
      </Row>

      <Table columns={columns} dataSource={transactions} rowKey="id" loading={loading} pagination={{ pageSize: 20 }} size="small" />

      <Modal title={transactionType === 'RECEIPT' ? 'Phiếu thu' : 'Phiếu chi'} open={modalVisible} onOk={handleSave} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="transaction_number" label="Số phiếu"><Input disabled /></Form.Item>
          <Form.Item name="transaction_date" label="Ngày" rules={[{ required: true }]}><DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" /></Form.Item>
          <Form.Item name="amount" label="Số tiền" rules={[{ required: true }]}><InputNumber style={{ width: '100%' }} min={0} formatter={v => formatVND(Number(v))} /></Form.Item>
          {transactionType === 'RECEIPT' ? (
            <Form.Item name="customer_id" label="Khách hàng">
              <Select allowClear placeholder="Chọn KH">{customers.map(c => <Select.Option key={c.id} value={c.id}>{c.name}</Select.Option>)}</Select>
            </Form.Item>
          ) : (
            <Form.Item name="supplier_id" label="Nhà cung cấp">
              <Select allowClear placeholder="Chọn NCC">{suppliers.map(s => <Select.Option key={s.id} value={s.id}>{s.name}</Select.Option>)}</Select>
            </Form.Item>
          )}
          <Form.Item name="description" label="Diễn giải"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default CashPage;
