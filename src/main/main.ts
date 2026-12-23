import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import Database from 'better-sqlite3';
import fs from 'fs';

let mainWindow: BrowserWindow | null = null;
let db: Database.Database | null = null;

// Get database path in user data directory
function getDatabasePath(): string {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'vlxd.db');
}

// Initialize database with error handling
function initDatabase(): Database.Database {
  const dbPath = getDatabasePath();
  console.log('Database path:', dbPath);
  
  // Ensure directory exists
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  
  const database = new Database(dbPath);
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');
  
  // Create tables
  createTables(database);
  
  return database;
}

function createTables(database: Database.Database) {
  database.exec(`
    -- Nhóm hàng hóa
    CREATE TABLE IF NOT EXISTS product_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Hàng hóa
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      group_id INTEGER REFERENCES product_groups(id),
      base_unit TEXT NOT NULL,
      default_price REAL DEFAULT 0,
      min_stock REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Khách hàng
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      opening_balance REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Nhà cung cấp
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      opening_balance REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Nhà vận chuyển
    CREATE TABLE IF NOT EXISTS carriers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      opening_balance REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Nhân viên
    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      position TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Kho hàng
    CREATE TABLE IF NOT EXISTS warehouses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      is_default INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Lô hàng tồn kho
    CREATE TABLE IF NOT EXISTS inventory_lots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lot_number TEXT UNIQUE NOT NULL,
      product_id INTEGER NOT NULL REFERENCES products(id),
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
      quantity_initial REAL NOT NULL,
      quantity_remaining REAL NOT NULL,
      unit_cost REAL NOT NULL,
      received_date DATE NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Đơn mua hàng
    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE NOT NULL,
      supplier_id INTEGER REFERENCES suppliers(id),
      order_date DATE NOT NULL,
      total_amount REAL DEFAULT 0,
      status TEXT DEFAULT 'DRAFT',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Chi tiết đơn mua
    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_price REAL NOT NULL,
      amount REAL NOT NULL
    );

    -- Đơn bán hàng
    CREATE TABLE IF NOT EXISTS sales_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE NOT NULL,
      customer_id INTEGER REFERENCES customers(id),
      order_date DATE NOT NULL,
      total_amount REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      profit REAL DEFAULT 0,
      status TEXT DEFAULT 'DRAFT',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Chi tiết đơn bán
    CREATE TABLE IF NOT EXISTS sales_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      lot_id INTEGER REFERENCES inventory_lots(id),
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_price REAL NOT NULL,
      unit_cost REAL DEFAULT 0,
      amount REAL NOT NULL
    );

    -- Phiếu thu/chi
    CREATE TABLE IF NOT EXISTS cash_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_number TEXT UNIQUE NOT NULL,
      transaction_type TEXT NOT NULL,
      transaction_date DATE NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT DEFAULT 'CASH',
      reference_type TEXT,
      reference_id INTEGER,
      customer_id INTEGER REFERENCES customers(id),
      supplier_id INTEGER REFERENCES suppliers(id),
      carrier_id INTEGER REFERENCES carriers(id),
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Loại chi phí
    CREATE TABLE IF NOT EXISTS expense_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      is_active INTEGER DEFAULT 1
    );

    -- Document sequences
    CREATE TABLE IF NOT EXISTS document_sequences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_type TEXT NOT NULL,
      current_date TEXT NOT NULL,
      current_number INTEGER DEFAULT 0,
      UNIQUE(doc_type, current_date)
    );

    -- Cài đặt
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT UNIQUE NOT NULL,
      value TEXT
    );
  `);

  // Insert default data
  const checkWarehouse = database.prepare("SELECT COUNT(*) as count FROM warehouses").get() as { count: number };
  if (checkWarehouse.count === 0) {
    database.exec(`
      INSERT INTO warehouses (code, name, is_default, is_active) VALUES ('KHO01', 'Kho chính', 1, 1);
      
      INSERT INTO expense_types (code, name) VALUES 
        ('DIEN', 'Tiền điện'),
        ('XANG', 'Tiền xăng'),
        ('LUONG', 'Tiền lương'),
        ('KHAC', 'Chi phí khác');
      
      INSERT INTO settings (key, value) VALUES 
        ('company_name', 'Showroom Trường Thịnh'),
        ('company_phone', '0967398812');
    `);
    console.log('Default data inserted');
  }
  
  console.log('Database initialized successfully');
}

// Create main window
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    show: false, // Don't show until ready
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  // Load content
  if (app.isPackaged) {
    // Production: load from built files
    const indexPath = path.join(__dirname, '../renderer/index.html');
    console.log('Loading:', indexPath);
    mainWindow.loadFile(indexPath);
  } else {
    // Development: load from Vite dev server
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC handlers for database operations
ipcMain.handle('db:select', (_, sql: string, params?: any[]) => {
  if (!db) throw new Error('Database not initialized');
  try {
    const stmt = db.prepare(sql);
    return params ? stmt.all(...params) : stmt.all();
  } catch (error) {
    console.error('DB Select Error:', error);
    throw error;
  }
});

ipcMain.handle('db:execute', (_, sql: string, params?: any[]) => {
  if (!db) throw new Error('Database not initialized');
  try {
    const stmt = db.prepare(sql);
    return params ? stmt.run(...params) : stmt.run();
  } catch (error) {
    console.error('DB Execute Error:', error);
    throw error;
  }
});

ipcMain.handle('db:exec', (_, sql: string) => {
  if (!db) throw new Error('Database not initialized');
  try {
    return db.exec(sql);
  } catch (error) {
    console.error('DB Exec Error:', error);
    throw error;
  }
});

// App lifecycle
app.whenReady().then(() => {
  try {
    db = initDatabase();
    createWindow();
  } catch (error) {
    console.error('Startup error:', error);
    dialog.showErrorBox('Lỗi khởi động', `Không thể khởi động ứng dụng: ${error}`);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (db) {
    db.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  dialog.showErrorBox('Lỗi', `Đã xảy ra lỗi: ${error.message}`);
});
