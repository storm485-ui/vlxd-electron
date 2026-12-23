import { useEffect, useState } from 'react';
import { Table, Tabs, Card, Statistic, Row, Col, message, Input } from 'antd';
import { BankOutlined, SearchOutlined } from '@ant-design/icons';
import { db } from '../database';

interface DebtRecord { id: number; code: string; name: string; opening_balance: number; current_balance: number; }

function DebtPage() {
  const [customers, setCustomers] = useState<DebtRecord[]>([]);
  const [suppliers, setSuppliers] = useState<DebtRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [customersData, suppliersData] = await Promise.all([
        db.select<DebtRecord>(`
          SELECT c.id, c.code, c.name, c.opening_balance,
            c.opening_balance + COALESCE((SELECT SUM(total_amount) FROM sales_orders WHERE customer_id = c.id AND status = 'COMPLETED'), 0)
            - COALESCE((SELECT SUM(amount) FROM cash_transactions WHERE customer_id = c.id AND transaction_type = 'RECEIPT'), 0) as current_balance
          FROM customers c WHERE c.is_active = 1 ORDER BY c.name
        `),
        db.select<DebtRecord>(`
          SELECT s.id, s.code, s.name, s.opening_balance,
            s.opening_balance + COALESCE((SELECT SUM(total_amount) FROM purchase_orders WHERE supplier_id = s.id AND status = 'COMPLETED'), 0)
            - COALESCE((SELECT SUM(amount) FROM cash_transactions WHERE supplier_id = s.id AND transaction_type = 'PAYMENT'), 0) as current_balance
          FROM suppliers s WHERE s.is_active = 1 ORDER BY s.name
        `)
      ]);
      setCustomers(customersData); setSuppliers(suppliersData);
    } catch (error) { message.error('Lỗi tải dữ liệu: ' + error); }
    finally { setLoading(false); }
  }

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v || 0);
  
  const filterData = (data: DebtRecord[]) => {
    if (!searchText) return data;
    const s = searchText.toLowerCase();
    return data.filter(d => d.code.toLowerCase().includes(s) || d.name.toLowerCase().includes(s));
  };

  const filteredCustomers = filterData(customers);
  const filteredSuppliers = filterData(suppliers);
  
  const totalReceivable = customers.reduce((sum, c) => sum + (c.current_balance > 0 ? c.current_balance : 0), 0);
  const totalPayable = suppliers.reduce((sum, s) => sum + (s.current_balance > 0 ? s.current_balance : 0), 0);

  const columns = [
    { title: 'Mã', dataIndex: 'code', width: 120 },
    { title: 'Tên', dataIndex: 'name' },
    { title: 'Dư đầu kỳ', dataIndex: 'opening_balance', width: 150, align: 'right' as const, render: (v: number) => formatVND(v) },
    { title: 'Dư hiện tại', dataIndex: 'current_balance', width: 150, align: 'right' as const,
      render: (v: number) => <span style={{ color: v > 0 ? '#cf1322' : v < 0 ? '#3f8600' : 'inherit', fontWeight: 'bold' }}>{formatVND(v)}</span>
    }
  ];

  return (
    <div className="page-card">
      <div className="page-title">
        <BankOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Công nợ</h2>
      </div>
      
      {/* Search bar */}
      <Input
        placeholder="🔍 Tìm kiếm theo mã hoặc tên..."
        prefix={<SearchOutlined />}
        value={searchText}
        onChange={e => setSearchText(e.target.value)}
        style={{ marginBottom: 16, maxWidth: 400 }}
        allowClear
      />
      
      <Row gutter={24} style={{ marginBottom: 24 }}>
        <Col span={12}>
          <Card><Statistic title="Tổng phải thu (KH)" value={totalReceivable} formatter={(v) => formatVND(Number(v))} valueStyle={{ color: '#cf1322' }} /></Card>
        </Col>
        <Col span={12}>
          <Card><Statistic title="Tổng phải trả (NCC)" value={totalPayable} formatter={(v) => formatVND(Number(v))} valueStyle={{ color: '#1890ff' }} /></Card>
        </Col>
      </Row>

      <Tabs items={[
        { key: 'receivable', label: `Công nợ khách hàng (${filteredCustomers.length})`,
          children: <Table columns={columns} dataSource={filteredCustomers} rowKey="id" loading={loading} pagination={{ pageSize: 20, showSizeChanger: true }} size="small" /> },
        { key: 'payable', label: `Công nợ NCC (${filteredSuppliers.length})`,
          children: <Table columns={columns} dataSource={filteredSuppliers} rowKey="id" loading={loading} pagination={{ pageSize: 20, showSizeChanger: true }} size="small" /> }
      ]} />
    </div>
  );
}

export default DebtPage;
