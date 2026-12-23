import { useState } from 'react';
import { Card, Button, Upload, message, List, Typography, Alert, Modal, Table } from 'antd';
import { UploadOutlined, FileExcelOutlined, CheckCircleOutlined, CloseCircleOutlined, EyeOutlined } from '@ant-design/icons';
import * as XLSX from 'xlsx';
import { db } from '../database';

const { Title } = Typography;

interface ImportResult { type: string; success: number; errors: string[]; }

function ImportPage() {
  const [importing, setImporting] = useState(false);
  const [results, setResults] = useState<ImportResult[]>([]);
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewTitle, setPreviewTitle] = useState('');

  // Parse number - handles both VN format (1.234.567,89) and US format (1,234,567.89)
  const parseNumber = (value: any): number => {
    if (value === null || value === undefined || value === '') return 0;
    if (typeof value === 'number') return value;
    let str = String(value).trim();
    
    // Check if it's VN format (dots as thousand sep, comma as decimal)
    // VN: 1.234.567,89 -> has more dots than commas
    const dotCount = (str.match(/\./g) || []).length;
    const commaCount = (str.match(/,/g) || []).length;
    
    if (dotCount > commaCount || (dotCount > 0 && commaCount === 0)) {
      // VN format or just integer with thousand seps
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US format
      str = str.replace(/,/g, '');
    }
    
    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
  };

  // Find column by header keywords
  const findColumn = (headers: string[], keywords: string[]): number => {
    for (let i = 0; i < headers.length; i++) {
      const h = String(headers[i] || '').toLowerCase();
      if (keywords.some(k => h.includes(k))) return i;
    }
    return -1;
  };

  const importCustomers = async (file: File): Promise<ImportResult> => {
    const result: ImportResult = { type: 'Khách hàng', success: 0, errors: [] };
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as any[][];

      // Find header row
      let headerRow = -1;
      let headers: string[] = [];
      for (let i = 0; i < Math.min(15, rows.length); i++) {
        const row = rows[i].map(c => String(c || '').toLowerCase());
        if (row.some(c => c.includes('mã') || c.includes('code') || c.includes('tên') || c.includes('name'))) {
          headerRow = i;
          headers = row;
          break;
        }
      }

      // Find column indexes
      const colCode = findColumn(headers, ['mã', 'code', 'ma']);
      const colName = findColumn(headers, ['tên', 'name', 'ten']);
      const colPhone = findColumn(headers, ['điện thoại', 'phone', 'sdt', 'dt', 'đt']);
      const colAddress = findColumn(headers, ['địa chỉ', 'address', 'dia chi']);
      const colBalance = findColumn(headers, ['công nợ', 'nợ', 'dư nợ', 'số dư', 'balance', 'debt', 'cong no', 'du no']);

      // If no header found, use default positions
      const iCode = colCode >= 0 ? colCode : 0;
      const iName = colName >= 0 ? colName : 1;
      const iPhone = colPhone >= 0 ? colPhone : 2;
      const iAddress = colAddress >= 0 ? colAddress : 3;
      const iBalance = colBalance >= 0 ? colBalance : 4;

      const startRow = headerRow >= 0 ? headerRow + 1 : 0;

      for (let i = startRow; i < rows.length; i++) {
        const row = rows[i];
        const code = String(row[iCode] || '').trim();
        const name = String(row[iName] || '').trim();
        
        if (!code || !name || code.toLowerCase().includes('mã') || code.toLowerCase().includes('tổng')) continue;

        try {
          const phone = String(row[iPhone] || '').trim();
          const address = String(row[iAddress] || '').trim();
          const balance = parseNumber(row[iBalance]);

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

      let headerRow = -1;
      let headers: string[] = [];
      for (let i = 0; i < Math.min(15, rows.length); i++) {
        const row = rows[i].map(c => String(c || '').toLowerCase());
        if (row.some(c => c.includes('mã') || c.includes('tên'))) {
          headerRow = i;
          headers = row;
          break;
        }
      }

      const colCode = findColumn(headers, ['mã', 'code']);
      const colName = findColumn(headers, ['tên', 'name']);
      const colPhone = findColumn(headers, ['điện thoại', 'phone', 'sdt']);
      const colAddress = findColumn(headers, ['địa chỉ', 'address']);
      const colBalance = findColumn(headers, ['công nợ', 'nợ', 'dư nợ', 'số dư', 'balance']);

      const iCode = colCode >= 0 ? colCode : 0;
      const iName = colName >= 0 ? colName : 1;
      const iPhone = colPhone >= 0 ? colPhone : 2;
      const iAddress = colAddress >= 0 ? colAddress : 3;
      const iBalance = colBalance >= 0 ? colBalance : 4;

      const startRow = headerRow >= 0 ? headerRow + 1 : 0;

      for (let i = startRow; i < rows.length; i++) {
        const row = rows[i];
        const code = String(row[iCode] || '').trim();
        const name = String(row[iName] || '').trim();
        if (!code || !name || code.toLowerCase().includes('mã') || code.toLowerCase().includes('tổng')) continue;

        try {
          await db.execute(
            'INSERT OR REPLACE INTO suppliers (code, name, phone, address, opening_balance, is_active) VALUES (?, ?, ?, ?, ?, 1)',
            [code, name, String(row[iPhone] || '').trim(), String(row[iAddress] || '').trim(), parseNumber(row[iBalance])]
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

      const warehouses = await db.select<{ id: number }>('SELECT id FROM warehouses WHERE is_default = 1 LIMIT 1');
      const warehouseId = warehouses[0]?.id || 1;
      const groups = new Map<string, number>();

      let startRow = 0;
      for (let i = 0; i < Math.min(15, rows.length); i++) {
        const row = rows[i];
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
          const quantity = parseNumber(row[4]);
          const value = parseNumber(row[5]);

          let groupId: number;
          if (groups.has(groupName)) {
            groupId = groups.get(groupName)!;
          } else {
            const existing = await db.select<{ id: number }>('SELECT id FROM product_groups WHERE name = ?', [groupName]);
            if (existing.length > 0) {
              groupId = existing[0].id;
            } else {
              const res = await db.execute('INSERT INTO product_groups (code, name) VALUES (?, ?)', [`GR${String(groups.size + 1).padStart(3, '0')}`, groupName]);
              groupId = res.lastInsertRowid;
            }
            groups.set(groupName, groupId);
          }

          await db.execute('INSERT OR REPLACE INTO products (code, name, group_id, base_unit, is_active) VALUES (?, ?, ?, ?, 1)', [code, name, groupId, unit]);
          const products = await db.select<{ id: number }>('SELECT id FROM products WHERE code = ?', [code]);
          const productId = products[0].id;

          if (quantity > 0) {
            const lotNumber = `INIT-${code}`;
            await db.execute('DELETE FROM inventory_lots WHERE lot_number = ?', [lotNumber]);
            await db.execute(
              'INSERT INTO inventory_lots (lot_number, product_id, warehouse_id, quantity_initial, quantity_remaining, unit_cost, received_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
              [lotNumber, productId, warehouseId, quantity, quantity, quantity > 0 ? value / quantity : 0, new Date().toISOString().slice(0, 10), 'Tồn đầu kỳ']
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

  const previewFile = async (file: File, title: string) => {
    const data = await file.arrayBuffer();
    const workbook = XLSX.read(data, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as any[][];
    setPreviewData(rows.slice(0, 20));
    setPreviewTitle(title);
    setPreviewVisible(true);
    return false;
  };

  const handleImport = async (file: File, type: 'customers' | 'suppliers' | 'products') => {
    setImporting(true);
    let result: ImportResult;
    switch (type) {
      case 'customers': result = await importCustomers(file); break;
      case 'suppliers': result = await importSuppliers(file); break;
      case 'products': result = await importProducts(file); break;
    }
    setResults(prev => [...prev, result]);
    setImporting(false);
    if (result.success > 0) message.success(`Đã import ${result.success} ${result.type}`);
    if (result.errors.length > 0) message.warning(`Có ${result.errors.length} lỗi`);
  };

  return (
    <div className="page-card">
      <div className="page-title">
        <FileExcelOutlined style={{ fontSize: 24, color: '#1890ff' }} />
        <h2>Import dữ liệu từ Excel</h2>
      </div>

      <Alert
        message="Hướng dẫn import - Tự động tìm cột theo tên"
        description={
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li><b>Khách hàng/NCC:</b> Cần có cột: Mã, Tên, Điện thoại (nếu có), Địa chỉ (nếu có), Công nợ/Dư nợ/Số dư</li>
            <li><b>Hàng hóa:</b> Cột: Mã SKU, Tên, ĐVT, Nhóm, Tồn đầu SL, Tồn đầu GT</li>
            <li><b>Lưu ý:</b> Hệ thống tự động tìm cột dựa theo tên header. Có thể xem trước file trước khi import.</li>
          </ul>
        }
        type="info"
        style={{ marginBottom: 24 }}
      />

      <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
        <Card style={{ flex: 1 }}>
          <Title level={5}>📋 Khách hàng</Title>
          <div style={{ display: 'flex', gap: 8 }}>
            <Upload accept=".xlsx,.xls" showUploadList={false} beforeUpload={(f) => { handleImport(f, 'customers'); return false; }}>
              <Button icon={<UploadOutlined />} loading={importing}>Import</Button>
            </Upload>
            <Upload accept=".xlsx,.xls" showUploadList={false} beforeUpload={(f) => previewFile(f, 'Preview: Khách hàng')}>
              <Button icon={<EyeOutlined />}>Xem trước</Button>
            </Upload>
          </div>
        </Card>

        <Card style={{ flex: 1 }}>
          <Title level={5}>🏭 Nhà cung cấp</Title>
          <div style={{ display: 'flex', gap: 8 }}>
            <Upload accept=".xlsx,.xls" showUploadList={false} beforeUpload={(f) => { handleImport(f, 'suppliers'); return false; }}>
              <Button icon={<UploadOutlined />} loading={importing}>Import</Button>
            </Upload>
            <Upload accept=".xlsx,.xls" showUploadList={false} beforeUpload={(f) => previewFile(f, 'Preview: NCC')}>
              <Button icon={<EyeOutlined />}>Xem trước</Button>
            </Upload>
          </div>
        </Card>

        <Card style={{ flex: 1 }}>
          <Title level={5}>📦 Hàng hóa + Tồn kho</Title>
          <div style={{ display: 'flex', gap: 8 }}>
            <Upload accept=".xlsx,.xls" showUploadList={false} beforeUpload={(f) => { handleImport(f, 'products'); return false; }}>
              <Button icon={<UploadOutlined />} loading={importing}>Import</Button>
            </Upload>
            <Upload accept=".xlsx,.xls" showUploadList={false} beforeUpload={(f) => previewFile(f, 'Preview: Hàng hóa')}>
              <Button icon={<EyeOutlined />}>Xem trước</Button>
            </Upload>
          </div>
        </Card>
      </div>

      {results.length > 0 && (
        <Card title="Kết quả import">
          <List
            dataSource={results}
            renderItem={(item) => (
              <List.Item>
                <List.Item.Meta
                  avatar={item.errors.length === 0 ? <CheckCircleOutlined style={{ fontSize: 24, color: '#52c41a' }} /> : <CloseCircleOutlined style={{ fontSize: 24, color: '#faad14' }} />}
                  title={<span>{item.type}: <b>{item.success}</b> thành công, <b>{item.errors.length}</b> lỗi</span>}
                  description={item.errors.length > 0 && <div style={{ maxHeight: 100, overflow: 'auto', fontSize: 12, color: '#ff4d4f' }}>{item.errors.slice(0, 5).map((e, i) => <div key={i}>{e}</div>)}</div>}
                />
              </List.Item>
            )}
          />
        </Card>
      )}

      <Modal title={previewTitle} open={previewVisible} onCancel={() => setPreviewVisible(false)} width={900} footer={null}>
        <div style={{ overflow: 'auto', maxHeight: 400 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <tbody>
              {previewData.map((row, i) => (
                <tr key={i} style={{ background: i === 0 ? '#f0f0f0' : 'white' }}>
                  <td style={{ border: '1px solid #ddd', padding: 4, fontWeight: 'bold', width: 30 }}>{i}</td>
                  {row.slice(0, 10).map((cell: any, j: number) => (
                    <td key={j} style={{ border: '1px solid #ddd', padding: 4, maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {String(cell || '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}

export default ImportPage;
