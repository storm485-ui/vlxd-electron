import { useEffect, useState } from 'react';
import { Card, Form, Input, Button, message, Divider, Typography } from 'antd';
import { SettingOutlined, SaveOutlined } from '@ant-design/icons';
import { db } from '../database';

const { Title, Text } = Typography;

function SettingsPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    try {
      const settings = await db.select<{ key: string; value: string }>('SELECT key, value FROM settings');
      const values: Record<string, string> = {};
      settings.forEach(s => { values[s.key] = s.value; });
      form.setFieldsValue(values);
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  }

  const handleSave = async () => {
    setLoading(true);
    try {
      const values = await form.validateFields();
      for (const [key, value] of Object.entries(values)) {
        await db.execute(
          'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
          [key, value || '']
        );
      }
      message.success('Đã lưu cài đặt');
    } catch (error) {
      message.error('Lỗi lưu: ' + error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-card">
      <div className="page-title">
        <SettingOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Cài đặt</h2>
      </div>

      <Card>
        <Form form={form} layout="vertical" style={{ maxWidth: 600 }}>
          <Title level={5}>Thông tin cửa hàng</Title>
          
          <Form.Item name="company_name" label="Tên cửa hàng">
            <Input placeholder="VD: Showroom Trường Thịnh" />
          </Form.Item>
          
          <Form.Item name="company_address" label="Địa chỉ">
            <Input.TextArea rows={2} />
          </Form.Item>
          
          <Form.Item name="company_phone" label="Số điện thoại">
            <Input placeholder="VD: 0967398812" />
          </Form.Item>

          <Divider />
          
          <Title level={5}>Thông tin ứng dụng</Title>
          <Text type="secondary">
            Phiên bản: 2.0.0<br />
            Công nghệ: Electron + React + SQLite<br />
            © 2026 Showroom Trường Thịnh
          </Text>

          <Divider />
          
          <Button type="primary" icon={<SaveOutlined />} onClick={handleSave} loading={loading}>
            Lưu cài đặt
          </Button>
        </Form>
      </Card>
    </div>
  );
}

export default SettingsPage;
