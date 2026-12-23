import { useState } from 'react';
import { Card, Button, Upload, message, Progress, List, Typography, Alert } from 'antd';
import { UploadOutlined, FileExcelOutlined, CheckCircleOutlined, CloseCircleOutlined } from '@ant-design/icons';
import * as XLSX from 'xlsx';
import { db } from '../database';

const { Title, Text } = Typography;

interface ImportResult {
  type: string;
  success: number;
  errors: string[];
}

function ImportPage() {
  const [importing, setImporting] = useState(false);
  const [results, setResults] = useState<ImportResult[]>([]);

  // Parse Vietnamese number format (1.234.567,89 or 1,234,567.89)
  const parseNumber = (value: any): number => {
    if (value === null || value === undefined || value === '') return 0;
    if (typeof value === 'number') return value;
    const str = String(value).trim();
    // Remove thousand separators and normalize decimal
    const normalized = str.replace(/\./g, '').replace(',', '.');
    const num = parseFloat(normalized);
    return isNaN(num) ? 0 : num;
  };

  const importCustomers = async (file: File): Promise<ImportResult> => {
    const result: ImportResult = { type: 'Khách hàng', success: 0, errors: [] };
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as any[][];

      // Find header row (contains "Mã" or "Code")
      let startRow = 0;
      for (let i = 0; i < Math.min(15, rows.length); i++) {
        const row = rows[i];
        if (row.some((cell: any) => String(cell).toLowerCase().includes('mã') || String(cell).toLowerCase().includes('code'))) {
          startRow = i + 1;
          break;
        }
      }

      for (let i = startRow; i < rows.length; i++) {
        const row = rows[i];
        if (!row[0] || !row[1]) continue;
        
        try {
          const code = String(row[0]).trim();
          const name = String(row[1]).trim();
          const phone = String(row[2] || '').trim();
          const address = String(row[3] || '').trim();
          const balance = parseNumber(row[4]);

          await db.execute(
            'INSERT OR REPLACE INTO customers (code, name, phone, address, opening_balance, is_active) VALUES (?, ?, ?, ?, ?, 1)',
            [code, name, phone, address, balance]
          );
          result.success++;
        } catch (err) {
          result.errors.push(`Dòng ${i + 1}: ${err}`);
        }
      }
    } catch (err) {
      result.errors.push(`Lỗi đọc file: ${err}`);
    }
    return result;
  };

  const importSuppliers = async (file: File): Promise<ImportResult> => {
    const result: ImportResult = { type: 'Nhà cung cấp', success: 0, errors: [] };
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as any[][];

      let startRow = 0;
      for (let i = 0; i < Math.min(15, rows.length); i++) {
        const row = rows[i];
        if (row.some((cell: any) => String(cell).toLowerCase().includes('mã'))) {
          startRow = i + 1;
          break;
        }
      }

      for (let i = startRow; i < rows.length; i++) {
        const row = rows[i];
        if (!row[0] || !row[1]) continue;
        
        try {
          await db.execute(
            'INSERT OR REPLACE INTO suppliers (code, name, phone, address, opening_balance, is_active) VALUES (?, ?, ?, ?, ?, 1)',
            [String(row[0]).trim(), String(row[1]).trim(), String(row[2] || '').trim(), String(row[3] || '').trim(), parseNumber(row[4])]
          );
          result.success++;
        } catch (err) {
          result.errors.push(`Dòng ${i + 1}: ${err}`);
        }
      }
    } catch (err) {
      result.errors.push(`Lỗi đọc file: ${err}`);
    }
    return result;
  };

  const importProducts = async (file: File): Promise<ImportResult> => {
    const result: ImportResult = { type: 'Hàng hóa', success: 0, errors: [] };
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as any[][];

      // Get default warehouse
      const warehouses = await db.select<{ id: number }>('SELECT id FROM warehouses WHERE is_default = 1 LIMIT 1');
      const warehouseId = warehouses[0]?.id || 1;

      // Map to store product groups
      const groups = new Map<string, number>();

      // Find data start row (look for row with product codes)
      let startRow = 0;
      for (let i = 0; i < Math.min(15, rows.length); i++) {
        const row = rows[i];
        // Check if this looks like a data row (has a code-like value in first column)
        if (row[0] && String(row[0]).match(/^[A-Z0-9]/i) && row[1] && String(row[1]).length > 3) {
          startRow = i;
          break;
        }
      }

      for (let i = startRow; i < rows.length; i++) {
        const row = rows[i];
        const code = String(row[0] || '').trim();
        const name = String(row[1] || '').trim();
        
        if (!code || !name || code.toLowerCase().includes('mã') || code.toLowerCase().includes('tổng')) continue;

        try {
          const unit = String(row[2] || 'Cái').trim();
          const groupName = String(row[3] || 'Khác').trim();
          const quantity = parseNumber(row[4]); // Tồn đầu kỳ - Số lượng
          const value = parseNumber(row[5]);    // Tồn đầu kỳ - Giá trị

          // Get or create product group
          let groupId: number;
          if (groups.has(groupName)) {
            groupId = groups.get(groupName)!;
          } else {
            const existing = await db.select<{ id: number }>('SELECT id FROM product_groups WHERE name = ?', [groupName]);
            if (existing.length > 0) {
              groupId = existing[0].id;
            } else {
              const groupCode = `GR${String(groups.size + 1).padStart(3, '0')}`;
              const res = await db.execute('INSERT INTO product_groups (code, name) VALUES (?, ?)', [groupCode, groupName]);
              groupId = res.lastInsertRowid;
            }
            groups.set(groupName, groupId);
          }

          // Insert product
          await db.execute(
            'INSERT OR REPLACE INTO products (code, name, group_id, base_unit, is_active) VALUES (?, ?, ?, ?, 1)',
            [code, name, groupId, unit]
          );

          // Get product ID
          const products = await db.select<{ id: number }>('SELECT id FROM products WHERE code = ?', [code]);
          const productId = products[0].id;

          // Create inventory lot if there's stock
          if (quantity > 0) {
            const unitCost = value / quantity;
            const lotNumber = `INIT-${code}`;
            
            // Delete existing init lot and create new one
            await db.execute('DELETE FROM inventory_lots WHERE lot_number = ?', [lotNumber]);
            await db.execute(
              'INSERT INTO inventory_lots (lot_number, product_id, warehouse_id, quantity_initial, quantity_remaining, unit_cost, received_date, notes) VALUES (?, ?, ?, ?, ?, ?, date("now"), ?)',
              [lotNumber, productId, warehouseId, quantity, quantity, unitCost, 'Tồn đầu kỳ từ Excel']
            );
          }

          result.success++;
        } catch (err) {
          result.errors.push(`Dòng ${i + 1} (${code}): ${err}`);
        }
      }
    } catch (err) {
      result.errors.push(`Lỗi đọc file: ${err}`);
    }
    return result;
  };

  const handleImport = async (file: File, type: 'customers' | 'suppliers' | 'products') => {
    setImporting(true);
    let result: ImportResult;
    
    switch (type) {
      case 'customers':
        result = await importCustomers(file);
        break;
      case 'suppliers':
        result = await importSuppliers(file);
        break;
      case 'products':
        result = await importProducts(file);
        break;
    }

    setResults(prev => [...prev, result]);
    setImporting(false);
    
    if (result.success > 0) {
      message.success(`Đã import ${result.success} ${result.type}`);
    }
    if (result.errors.length > 0) {
      message.warning(`Có ${result.errors.length} lỗi`);
    }
  };

  return (
    <div className="page-card">
      <div className="page-title">
        <FileExcelOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Import dữ liệu từ Excel</h2>
      </div>

      <Alert
        message="Hướng dẫn import"
        description={
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li><b>Khách hàng:</b> Cột: Mã, Tên, Điện thoại, Địa chỉ, Công nợ đầu kỳ</li>
            <li><b>Nhà cung cấp:</b> Cột: Mã, Tên, Điện thoại, Địa chỉ, Công nợ đầu kỳ</li>
            <li><b>Hàng hóa:</b> File "Tổng hợp nhập xuất tồn kho" - Cột: Mã SKU, Tên, ĐVT, Nhóm, Tồn đầu SL, Tồn đầu GT</li>
          </ul>
        }
        type="info"
        style={{ marginBottom: 24 }}
      />

      <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
        <Card style={{ flex: 1 }}>
          <Title level={5}>📋 Khách hàng</Title>
          <Upload
            accept=".xlsx,.xls"
            showUploadList={false}
            beforeUpload={(file) => { handleImport(file, 'customers'); return false; }}
          >
            <Button icon={<UploadOutlined />} loading={importing}>Chọn file Excel</Button>
          </Upload>
        </Card>

        <Card style={{ flex: 1 }}>
          <Title level={5}>🏭 Nhà cung cấp</Title>
          <Upload
            accept=".xlsx,.xls"
            showUploadList={false}
            beforeUpload={(file) => { handleImport(file, 'suppliers'); return false; }}
          >
            <Button icon={<UploadOutlined />} loading={importing}>Chọn file Excel</Button>
          </Upload>
        </Card>

        <Card style={{ flex: 1 }}>
          <Title level={5}>📦 Hàng hóa + Tồn kho</Title>
          <Upload
            accept=".xlsx,.xls"
            showUploadList={false}
            beforeUpload={(file) => { handleImport(file, 'products'); return false; }}
          >
            <Button icon={<UploadOutlined />} loading={importing}>Chọn file Excel</Button>
          </Upload>
        </Card>
      </div>

      {results.length > 0 && (
        <Card title="Kết quả import">
          <List
            dataSource={results}
            renderItem={(item) => (
              <List.Item>
                <List.Item.Meta
                  avatar={item.errors.length === 0 ? 
                    <CheckCircleOutlined style={{ fontSize: 24, color: '#52c41a' }} /> :
                    <CloseCircleOutlined style={{ fontSize: 24, color: '#faad14' }} />
                  }
                  title={<span>{item.type}: <b>{item.success}</b> thành công, <b>{item.errors.length}</b> lỗi</span>}
                  description={item.errors.length > 0 && (
                    <div style={{ maxHeight: 100, overflow: 'auto', fontSize: 12, color: '#ff4d4f' }}>
                      {item.errors.slice(0, 5).map((e, i) => <div key={i}>{e}</div>)}
                      {item.errors.length > 5 && <div>... và {item.errors.length - 5} lỗi khác</div>}
                    </div>
                  )}
                />
              </List.Item>
            )}
          />
        </Card>
      )}
    </div>
  );
}

export default ImportPage;
