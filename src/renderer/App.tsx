import { useState } from 'react';
import { Layout, Menu, Typography, message } from 'antd';
import {
  HomeOutlined,
  AppstoreOutlined,
  ShoppingCartOutlined,
  ShoppingOutlined,
  BankOutlined,
  WalletOutlined,
  BarChartOutlined,
  UploadOutlined,
  SettingOutlined,
  UserOutlined,
  TeamOutlined,
  CarOutlined,
  IdcardOutlined
} from '@ant-design/icons';

// Pages
import DashboardPage from './pages/DashboardPage';
import ProductsPage from './pages/ProductsPage';
import CustomersPage from './pages/CustomersPage';
import SuppliersPage from './pages/SuppliersPage';
import CarriersPage from './pages/CarriersPage';
import EmployeesPage from './pages/EmployeesPage';
import PurchasePage from './pages/PurchasePage';
import SalesPage from './pages/SalesPage';
import DebtPage from './pages/DebtPage';
import CashPage from './pages/CashPage';
import ReportsPage from './pages/ReportsPage';
import ImportPage from './pages/ImportPage';
import SettingsPage from './pages/SettingsPage';

const { Header, Sider, Content } = Layout;
const { Title, Text } = Typography;

type PageKey = 'dashboard' | 'products' | 'customers' | 'suppliers' | 'carriers' | 'employees' 
  | 'purchase' | 'sales' | 'debt' | 'cash' | 'reports' | 'import' | 'settings';

const menuItems = [
  { key: 'dashboard', icon: <HomeOutlined />, label: 'Tổng quan' },
  {
    key: 'catalog',
    icon: <AppstoreOutlined />,
    label: 'Danh mục',
    children: [
      { key: 'products', icon: <AppstoreOutlined />, label: 'Hàng hóa' },
      { key: 'customers', icon: <UserOutlined />, label: 'Khách hàng' },
      { key: 'suppliers', icon: <TeamOutlined />, label: 'Nhà cung cấp' },
      { key: 'carriers', icon: <CarOutlined />, label: 'Nhà vận chuyển' },
      { key: 'employees', icon: <IdcardOutlined />, label: 'Nhân viên' },
    ]
  },
  { key: 'purchase', icon: <ShoppingCartOutlined />, label: 'Mua hàng' },
  { key: 'sales', icon: <ShoppingOutlined />, label: 'Bán hàng' },
  { key: 'debt', icon: <BankOutlined />, label: 'Công nợ' },
  { key: 'cash', icon: <WalletOutlined />, label: 'Quỹ tiền' },
  { key: 'reports', icon: <BarChartOutlined />, label: 'Báo cáo' },
  { key: 'import', icon: <UploadOutlined />, label: 'Import Excel' },
  { key: 'settings', icon: <SettingOutlined />, label: 'Cài đặt' },
];

function App() {
  const [currentPage, setCurrentPage] = useState<PageKey>('dashboard');
  const [collapsed, setCollapsed] = useState(false);

  const handleMenuClick = (e: { key: string }) => {
    setCurrentPage(e.key as PageKey);
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <DashboardPage />;
      case 'products': return <ProductsPage />;
      case 'customers': return <CustomersPage />;
      case 'suppliers': return <SuppliersPage />;
      case 'carriers': return <CarriersPage />;
      case 'employees': return <EmployeesPage />;
      case 'purchase': return <PurchasePage />;
      case 'sales': return <SalesPage />;
      case 'debt': return <DebtPage />;
      case 'cash': return <CashPage />;
      case 'reports': return <ReportsPage />;
      case 'import': return <ImportPage />;
      case 'settings': return <SettingsPage />;
      default: return <DashboardPage />;
    }
  };

  const today = new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return (
    <Layout className="app-layout">
      <Header className="app-header">
        <div className="app-logo">
          <span>🏗️</span>
          <span>VLXD Manager</span>
        </div>
        <Title level={4} style={{ margin: 0 }}>Showroom Trường Thịnh - Vật liệu xây dựng</Title>
        <Text type="secondary">{today}</Text>
      </Header>
      
      <Layout>
        <Sider
          className="app-sider"
          collapsible
          collapsed={collapsed}
          onCollapse={setCollapsed}
          width={220}
          theme="light"
        >
          <Menu
            mode="inline"
            selectedKeys={[currentPage]}
            defaultOpenKeys={['catalog']}
            onClick={handleMenuClick}
            items={menuItems}
            style={{ height: '100%', borderRight: 0 }}
          />
        </Sider>
        
        <Content className="app-content">
          {renderPage()}
        </Content>
      </Layout>
    </Layout>
  );
}

export default App;
