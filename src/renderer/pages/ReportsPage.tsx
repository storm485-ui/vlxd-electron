import { useState } from 'react';
import { Card, Tabs, DatePicker, Button, Table, message, Row, Col, Statistic } from 'antd';
import { BarChartOutlined, FileExcelOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { db } from '../database';

function ReportsPage() {
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [inventoryData, setInventoryData] = useState<any[]>([]);
  const [salesData, setSalesData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadInventoryReport = async () => {
    setLoading(true);
    try {
      const data = await db.select(`
        SELECT p.code, p.name, p.base_unit, g.name as group_name,
          COALESCE(SUM(l.quantity_remaining), 0) as quantity,
          COALESCE(SUM(l.quantity_remaining * l.unit_cost), 0) as value
        FROM products p
        LEFT JOIN product_groups g ON p.group_id = g.id
        LEFT JOIN inventory_lots l ON p.id = l.product_id
        WHERE p.is_active = 1
        GROUP BY p.id
        ORDER BY p.code
      `);
      setInventoryData(data);
    } catch (error) { message.error('Lỗi tải báo cáo: ' + error); }
    finally { setLoading(false); }
  };

  const loadSalesReport = async () => {
    setLoading(true);
    try {
      const [from, to] = dateRange;
      const data = await db.select(`
        SELECT so.order_number, so.order_date, c.name as customer_name,
          so.total_amount, so.total_cost, so.profit
        FROM sales_orders so
        LEFT JOIN customers c ON so.customer_id = c.id
        WHERE so.status = 'COMPLETED' AND so.order_date BETWEEN ? AND ?
        ORDER BY so.order_date DESC
      `, [from.format('YYYY-MM-DD'), to.format('YYYY-MM-DD')]);
      setSalesData(data);
    } catch (error) { message.error('Lỗi tải báo cáo: ' + error); }
    finally { setLoading(false); }
  };

  const formatVND = (v: number) => new Intl.NumberFormat('vi-VN').format(v || 0);
  const totalInventoryValue = inventoryData.reduce((s, r) => s + (r.value || 0), 0);
  const totalSales = salesData.reduce((s, r) => s + (r.total_amount || 0), 0);
  const totalProfit = salesData.reduce((s, r) => s + (r.profit || 0), 0);

  return (
    <div className="page-card">
      <div className="page-title">
        <BarChartOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Báo cáo</h2>
      </div>

      <Tabs items={[
        { key: 'inventory', label: 'Tồn kho', children: (
          <>
            <Button type="primary" onClick={loadInventoryReport} loading={loading} style={{ marginBottom: 16 }}>Xem báo cáo tồn kho</Button>
            <Card style={{ marginBottom: 16 }}>
              <Statistic title="Tổng giá trị tồn kho" value={totalInventoryValue} formatter={(v) => formatVND(Number(v))} />
            </Card>
            <Table size="small" dataSource={inventoryData} rowKey="code" loading={loading} pagination={{ pageSize: 20 }}
              columns={[
                { title: 'Mã SP', dataIndex: 'code', width: 100 },
                { title: 'Tên SP', dataIndex: 'name' },
                { title: 'Nhóm', dataIndex: 'group_name', width: 150 },
                { title: 'ĐVT', dataIndex: 'base_unit', width: 80 },
                { title: 'Tồn kho', dataIndex: 'quantity', width: 100, align: 'right' as const, render: (v: number) => formatVND(v) },
                { title: 'Giá trị', dataIndex: 'value', width: 150, align: 'right' as const, render: (v: number) => formatVND(v) }
              ]}
            />
          </>
        )},
        { key: 'sales', label: 'Bán hàng', children: (
          <>
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col>
                <DatePicker.RangePicker value={dateRange} onChange={(v) => v && setDateRange(v as [Dayjs, Dayjs])} format="DD/MM/YYYY" />
              </Col>
              <Col>
                <Button type="primary" onClick={loadSalesReport} loading={loading}>Xem báo cáo</Button>
              </Col>
            </Row>
            <Row gutter={24} style={{ marginBottom: 16 }}>
              <Col span={12}><Card><Statistic title="Tổng doanh thu" value={totalSales} formatter={(v) => formatVND(Number(v))} /></Card></Col>
              <Col span={12}><Card><Statistic title="Tổng lợi nhuận" value={totalProfit} formatter={(v) => formatVND(Number(v))} valueStyle={{ color: totalProfit >= 0 ? '#3f8600' : '#cf1322' }} /></Card></Col>
            </Row>
            <Table size="small" dataSource={salesData} rowKey="order_number" loading={loading} pagination={{ pageSize: 20 }}
              columns={[
                { title: 'Số đơn', dataIndex: 'order_number', width: 150 },
                { title: 'Ngày', dataIndex: 'order_date', width: 120, render: (v: string) => dayjs(v).format('DD/MM/YYYY') },
                { title: 'Khách hàng', dataIndex: 'customer_name' },
                { title: 'Doanh thu', dataIndex: 'total_amount', width: 150, align: 'right' as const, render: (v: number) => formatVND(v) },
                { title: 'Giá vốn', dataIndex: 'total_cost', width: 150, align: 'right' as const, render: (v: number) => formatVND(v) },
                { title: 'Lợi nhuận', dataIndex: 'profit', width: 150, align: 'right' as const, render: (v: number) => <span style={{ color: v >= 0 ? '#3f8600' : '#cf1322' }}>{formatVND(v)}</span> }
              ]}
            />
          </>
        )}
      ]} />
    </div>
  );
}

export default ReportsPage;
