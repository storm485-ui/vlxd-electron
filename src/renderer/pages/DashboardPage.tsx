import { useEffect, useState } from 'react';
import { Card, Row, Col, Statistic, Typography } from 'antd';
import {
  ShoppingCartOutlined,
  ShoppingOutlined,
  AppstoreOutlined,
  TeamOutlined,
  DollarOutlined,
  InboxOutlined
} from '@ant-design/icons';
import { db } from '../database';

const { Title } = Typography;

interface Stats {
  totalProducts: number;
  totalCustomers: number;
  totalSuppliers: number;
  totalPurchases: number;
  totalSales: number;
  totalInventoryValue: number;
}

function DashboardPage() {
  const [stats, setStats] = useState<Stats>({
    totalProducts: 0,
    totalCustomers: 0,
    totalSuppliers: 0,
    totalPurchases: 0,
    totalSales: 0,
    totalInventoryValue: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  async function loadStats() {
    try {
      const products = await db.select<{ count: number }>('SELECT COUNT(*) as count FROM products WHERE is_active = 1');
      const customers = await db.select<{ count: number }>('SELECT COUNT(*) as count FROM customers WHERE is_active = 1');
      const suppliers = await db.select<{ count: number }>('SELECT COUNT(*) as count FROM suppliers WHERE is_active = 1');
      const purchases = await db.select<{ total: number }>('SELECT COALESCE(SUM(total_amount), 0) as total FROM purchase_orders WHERE status = "COMPLETED"');
      const sales = await db.select<{ total: number }>('SELECT COALESCE(SUM(total_amount), 0) as total FROM sales_orders WHERE status = "COMPLETED"');
      const inventory = await db.select<{ total: number }>('SELECT COALESCE(SUM(quantity_remaining * unit_cost), 0) as total FROM inventory_lots');

      setStats({
        totalProducts: products[0]?.count || 0,
        totalCustomers: customers[0]?.count || 0,
        totalSuppliers: suppliers[0]?.count || 0,
        totalPurchases: purchases[0]?.total || 0,
        totalSales: sales[0]?.total || 0,
        totalInventoryValue: inventory[0]?.total || 0
      });
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setLoading(false);
    }
  }

  const formatVND = (value: number) => {
    return new Intl.NumberFormat('vi-VN').format(value) + ' đ';
  };

  return (
    <div className="page-card">
      <div className="page-title">
        <Title level={3}>📊 Tổng quan</Title>
      </div>

      <Row gutter={[24, 24]}>
        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Hàng hóa"
              value={stats.totalProducts}
              prefix={<AppstoreOutlined />}
              suffix="sản phẩm"
              loading={loading}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Khách hàng"
              value={stats.totalCustomers}
              prefix={<TeamOutlined />}
              suffix="khách"
              loading={loading}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Nhà cung cấp"
              value={stats.totalSuppliers}
              prefix={<ShoppingCartOutlined />}
              suffix="NCC"
              loading={loading}
            />
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Giá trị tồn kho"
              value={stats.totalInventoryValue}
              prefix={<InboxOutlined />}
              formatter={(value) => formatVND(Number(value))}
              loading={loading}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Tổng mua hàng"
              value={stats.totalPurchases}
              prefix={<ShoppingCartOutlined />}
              formatter={(value) => formatVND(Number(value))}
              valueStyle={{ color: '#cf1322' }}
              loading={loading}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Tổng bán hàng"
              value={stats.totalSales}
              prefix={<ShoppingOutlined />}
              formatter={(value) => formatVND(Number(value))}
              valueStyle={{ color: '#3f8600' }}
              loading={loading}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}

export default DashboardPage;
