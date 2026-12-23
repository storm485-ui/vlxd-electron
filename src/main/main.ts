import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import log from 'electron-log';

// Setup logging FIRST
log.transports.file.level = 'debug';
log.transports.console.level = 'debug';

log.info('======================');
log.info('=== APP STARTING ===');
log.info('======================');
log.info('Time:', new Date().toISOString());
log.info('App path:', app.getAppPath());
log.info('User data:', app.getPath('userData'));
log.info('Is packaged:', app.isPackaged);
log.info('Platform:', process.platform);
log.info('Arch:', process.arch);
log.info('Node version:', process.version);
log.info('Electron version:', process.versions.electron);

let mainWindow: BrowserWindow | null = null;
let db: any = null;
let dbPath: string = '';
let SQL: any = null;

// Get database path
function getDatabasePath(): string {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'vlxd.db');
}

// Save database to file
function saveDatabase() {
  if (db && dbPath) {
    try {
      const data = db.export();
      const buffer = Buffer.from(data);
      fs.writeFileSync(dbPath, buffer);
      log.debug('Database saved');
    } catch (err) {
      log.error('Failed to save database:', err);
    }
  }
}

// Initialize database (async)
async function initDatabase(): Promise<void> {
  dbPath = getDatabasePath();
  log.info('Database path:', dbPath);
  
  // Ensure directory exists
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  // Initialize SQL.js
  log.info('Loading SQL.js...');
  const initSqlJs = require('sql.js');
  SQL = await initSqlJs();
  log.info('SQL.js loaded');

  // Load existing database or create new
  if (fs.existsSync(dbPath)) {
    log.info('Loading existing database...');
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    log.info('Creating new database...');
    db = new SQL.Database();
  }

  // Create tables
  createTables();
  
  // Save
  saveDatabase();
  log.info('Database initialized');
}

function createTables() {
  log.info('Creating tables...');
  
  const schema = `
    CREATE TABLE IF NOT EXISTS product_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, description TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, group_id INTEGER, base_unit TEXT NOT NULL, default_price REAL DEFAULT 0, min_stock REAL DEFAULT 0, is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, phone TEXT, address TEXT, opening_balance REAL DEFAULT 0, is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS suppliers (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, phone TEXT, address TEXT, opening_balance REAL DEFAULT 0, is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS carriers (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, phone TEXT, opening_balance REAL DEFAULT 0, is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS employees (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, phone TEXT, position TEXT, is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS warehouses (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, is_default INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS inventory_lots (id INTEGER PRIMARY KEY AUTOINCREMENT, lot_number TEXT UNIQUE NOT NULL, product_id INTEGER NOT NULL, warehouse_id INTEGER NOT NULL, quantity_initial REAL NOT NULL, quantity_remaining REAL NOT NULL, unit_cost REAL NOT NULL, received_date DATE NOT NULL, notes TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS purchase_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, order_number TEXT UNIQUE NOT NULL, supplier_id INTEGER, order_date DATE NOT NULL, total_amount REAL DEFAULT 0, status TEXT DEFAULT 'DRAFT', notes TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS purchase_order_items (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL, product_id INTEGER NOT NULL, quantity REAL NOT NULL, unit TEXT NOT NULL, unit_price REAL NOT NULL, amount REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS sales_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, order_number TEXT UNIQUE NOT NULL, customer_id INTEGER, order_date DATE NOT NULL, total_amount REAL DEFAULT 0, total_cost REAL DEFAULT 0, profit REAL DEFAULT 0, status TEXT DEFAULT 'DRAFT', notes TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS sales_order_items (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL, product_id INTEGER NOT NULL, lot_id INTEGER, quantity REAL NOT NULL, unit TEXT NOT NULL, unit_price REAL NOT NULL, unit_cost REAL DEFAULT 0, amount REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS cash_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, transaction_number TEXT UNIQUE NOT NULL, transaction_type TEXT NOT NULL, transaction_date DATE NOT NULL, amount REAL NOT NULL, payment_method TEXT DEFAULT 'CASH', reference_type TEXT, reference_id INTEGER, customer_id INTEGER, supplier_id INTEGER, carrier_id INTEGER, description TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS expense_types (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, is_active INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS document_sequences (id INTEGER PRIMARY KEY AUTOINCREMENT, doc_type TEXT NOT NULL, current_date TEXT NOT NULL, current_number INTEGER DEFAULT 0, UNIQUE(doc_type, current_date));
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE NOT NULL, value TEXT);
  `;
  
  db.run(schema);

  // Insert default data
  try {
    const result = db.exec("SELECT COUNT(*) as count FROM warehouses");
    const count = result.length > 0 && result[0].values.length > 0 ? result[0].values[0][0] : 0;
    
    if (count === 0) {
      db.run("INSERT INTO warehouses (code, name, is_default, is_active) VALUES ('KHO01', 'Kho chính', 1, 1)");
      db.run("INSERT INTO settings (key, value) VALUES ('company_name', 'Showroom Trường Thịnh')");
      db.run("INSERT INTO settings (key, value) VALUES ('company_phone', '0967398812')");
      log.info('Default data inserted');
    }
  } catch (err) {
    log.warn('Default data may already exist:', err);
  }
  
  log.info('Tables ready');
}

// Create main window - SYNCHRONOUS, shows immediately
function createWindow() {
  log.info('Creating window...');
  
  const preloadPath = path.join(__dirname, 'preload.js');
  log.info('Preload path:', preloadPath);
  log.info('Preload exists:', fs.existsSync(preloadPath));
  
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    show: true,  // SHOW IMMEDIATELY
    backgroundColor: '#f5f5f5',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: preloadPath
    }
  });

  log.info('Window created, loading content...');

  // Load content
  let loadPath: string;
  if (app.isPackaged) {
    loadPath = path.join(__dirname, '../renderer/index.html');
    log.info('Production mode');
    log.info('Loading file:', loadPath);
    log.info('File exists:', fs.existsSync(loadPath));
    
    if (!fs.existsSync(loadPath)) {
      dialog.showErrorBox('Lỗi', `Không tìm thấy file: ${loadPath}`);
      app.quit();
      return;
    }
    
    mainWindow.loadFile(loadPath);
  } else {
    loadPath = 'http://localhost:5173';
    log.info('Development mode, loading:', loadPath);
    mainWindow.loadURL(loadPath);
    mainWindow.webContents.openDevTools();
  }

  mainWindow.webContents.on('did-finish-load', () => {
    log.info('Page loaded successfully!');
  });

  mainWindow.webContents.on('did-fail-load', (_, errorCode, errorDescription) => {
    log.error('Failed to load:', errorCode, errorDescription);
    dialog.showErrorBox('Lỗi tải trang', `${errorCode}: ${errorDescription}`);
  });

  mainWindow.on('closed', () => {
    log.info('Window closed');
    mainWindow = null;
  });
  
  log.info('Window setup complete');
}

// IPC handlers
ipcMain.handle('db:select', async (_, sql: string, params?: any[]) => {
  if (!db) {
    log.warn('DB not ready, waiting...');
    await new Promise(resolve => setTimeout(resolve, 1000));
    if (!db) throw new Error('Database not initialized');
  }
  
  try {
    const stmt = db.prepare(sql);
    if (params) stmt.bind(params);
    
    const results: any[] = [];
    while (stmt.step()) {
      results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
  } catch (error) {
    log.error('DB Select Error:', error);
    throw error;
  }
});

ipcMain.handle('db:execute', async (_, sql: string, params?: any[]) => {
  if (!db) {
    log.warn('DB not ready, waiting...');
    await new Promise(resolve => setTimeout(resolve, 1000));
    if (!db) throw new Error('Database not initialized');
  }
  
  try {
    if (params) {
      db.run(sql, params);
    } else {
      db.run(sql);
    }
    
    const result = db.exec("SELECT last_insert_rowid() as id, changes() as changes");
    const lastInsertRowid = result.length > 0 ? result[0].values[0][0] : 0;
    const changes = result.length > 0 ? result[0].values[0][1] : 0;
    
    saveDatabase();
    return { lastInsertRowid, changes };
  } catch (error) {
    log.error('DB Execute Error:', error);
    throw error;
  }
});

ipcMain.handle('db:exec', async (_, sql: string) => {
  if (!db) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    if (!db) throw new Error('Database not initialized');
  }
  
  try {
    db.run(sql);
    saveDatabase();
  } catch (error) {
    log.error('DB Exec Error:', error);
    throw error;
  }
});

// App lifecycle
app.whenReady().then(async () => {
  log.info('App ready event received');
  
  try {
    // Create window FIRST so user sees something
    createWindow();
    log.info('Window created');
    
    // Initialize database in background
    await initDatabase();
    log.info('Database ready');
    
  } catch (error: any) {
    log.error('Startup error:', error);
    dialog.showErrorBox('Lỗi khởi động', `${error.message}\n\nLog: ${log.transports.file.getFile().path}`);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  log.info('All windows closed');
  saveDatabase();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  log.info('App quitting');
  saveDatabase();
});

// Auto-save every 30 seconds
setInterval(saveDatabase, 30000);

// Error handlers
process.on('uncaughtException', (error) => {
  log.error('Uncaught Exception:', error);
  dialog.showErrorBox('Lỗi', `${error.message}\n\nLog: ${log.transports.file.getFile().path}`);
});

process.on('unhandledRejection', (reason) => {
  log.error('Unhandled Rejection:', reason);
});

log.info('Main process script fully loaded');
