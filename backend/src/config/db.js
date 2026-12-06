
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.resolve(__dirname, '../../tech_store.db');

let db;

async function inicializarBanco() {
  const SQL = await initSqlJs({
    locateFile: (file) =>
      path.resolve(__dirname, '../../node_modules/sql.js/dist', file)
  });

  if (fs.existsSync(DB_PATH)) {
    const arquivo = fs.readFileSync(DB_PATH);
    db = new SQL.Database(arquivo);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON;');

  // Estrutura original do sistema
  db.run(`
    CREATE TABLE IF NOT EXISTS categorias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS produtos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      descricao TEXT,
      marca TEXT,
      modelo TEXT,
      categoria_id INTEGER,
      sku TEXT UNIQUE,
      preco_compra REAL DEFAULT 0,
      preco_venda REAL NOT NULL DEFAULT 0,
      estoque_atual INTEGER NOT NULL DEFAULT 0,
      estoque_minimo INTEGER NOT NULL DEFAULT 0,
      imagem_url TEXT,
      ativo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (categoria_id) REFERENCES categorias(id)
    );

    CREATE TABLE IF NOT EXISTS movimentacoes_estoque (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      produto_id INTEGER NOT NULL,
      tipo TEXT NOT NULL CHECK (
        tipo IN ('ENTRADA', 'SAIDA', 'AJUSTE')
      ),
      quantidade INTEGER NOT NULL,
      saldo_anterior INTEGER NOT NULL,
      saldo_posterior INTEGER NOT NULL,
      observacao TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (produto_id) REFERENCES produtos(id)
    );

    CREATE TABLE IF NOT EXISTS vendas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente TEXT NOT NULL,
      email TEXT NOT NULL,
      telefone TEXT,
      cpf TEXT,
      cep TEXT NOT NULL,
      endereco TEXT NOT NULL,
      numero TEXT NOT NULL,
      complemento TEXT,
      bairro TEXT NOT NULL,
      cidade TEXT NOT NULL,
      estado TEXT NOT NULL,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'CONFIRMADA',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS itens_venda (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venda_id INTEGER NOT NULL,
      produto_id INTEGER NOT NULL,
      produto_nome TEXT NOT NULL,
      quantidade INTEGER NOT NULL,
      preco_unitario REAL NOT NULL,
      subtotal REAL NOT NULL,
      FOREIGN KEY (venda_id) REFERENCES vendas(id),
      FOREIGN KEY (produto_id) REFERENCES produtos(id)
    );
  `);

  // Cadastro de empresas (Pessoa Jurídica)
  db.run(`
    CREATE TABLE IF NOT EXISTS empresas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cnpj TEXT NOT NULL UNIQUE,
      razao_social TEXT NOT NULL,
      nome_fantasia TEXT,
      situacao_cadastral TEXT,
      cnae TEXT,
      email TEXT,
      telefone TEXT,
      cep TEXT,
      endereco TEXT,
      numero TEXT,
      complemento TEXT,
      bairro TEXT,
      cidade TEXT,
      estado TEXT,
      responsavel TEXT,
      observacoes TEXT,
      ativo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Orçamentos comerciais para empresas
    CREATE TABLE IF NOT EXISTS orcamentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'EM_ANALISE',
      subtotal REAL NOT NULL DEFAULT 0,
      desconto REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0,
      validade TEXT,
      observacoes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (empresa_id) REFERENCES empresas(id)
    );

    -- Produtos que compõem cada orçamento
    CREATE TABLE IF NOT EXISTS itens_orcamento (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      orcamento_id INTEGER NOT NULL,
      produto_id INTEGER,
      produto_nome TEXT NOT NULL,
      quantidade INTEGER NOT NULL,
      preco_unitario REAL NOT NULL,
      subtotal REAL NOT NULL,
      FOREIGN KEY (orcamento_id) REFERENCES orcamentos(id),
      FOREIGN KEY (produto_id) REFERENCES produtos(id) ON DELETE SET NULL
    );
  `);

  // Compatibilidade com vendas antigas:
  // adiciona empresa_id somente se a coluna ainda não existir.
  const colunasVendas = db.exec('PRAGMA table_info(vendas);');

  const possuiEmpresaId =
    colunasVendas.length > 0 &&
    colunasVendas[0].values.some(coluna => coluna[1] === 'empresa_id');

  if (!possuiEmpresaId) {
    db.run('ALTER TABLE vendas ADD COLUMN empresa_id INTEGER;');
  }

  // Índices para facilitar consultas
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_empresas_cnpj
    ON empresas(cnpj);

    CREATE INDEX IF NOT EXISTS idx_orcamentos_empresa
    ON orcamentos(empresa_id);

    CREATE INDEX IF NOT EXISTS idx_orcamentos_status
    ON orcamentos(status);

    CREATE INDEX IF NOT EXISTS idx_vendas_empresa
    ON vendas(empresa_id);
  `);

  // Categorias iniciais
  const categorias = [
    'Computadores',
    'Smartphones',
    'Áudio',
    'Periféricos'
  ];

  for (const nome of categorias) {
    db.run(
      'INSERT OR IGNORE INTO categorias (nome) VALUES (?)',
      [nome]
    );
  }

  // Produtos de demonstração (só entram se a tabela estiver vazia).
  // No Render gratuito o disco é apagado a cada reinício, então o banco
  // volta vazio; este bloco garante que a loja sempre abra com produtos.
  const totalProdutos = db.exec('SELECT COUNT(*) FROM produtos')[0].values[0][0];

  if (totalProdutos === 0) {
    const demonstracao = [
      ['Notebook Gamer 15.6"', 'Ryzen 7, 16 GB de RAM e SSD de 512 GB', 'Acer', 'Nitro 5', 'Computadores', 'NB-001', 4200, 5499.9, 8],
      ['Smartphone 128 GB', 'Tela AMOLED de 6,5" e câmera tripla', 'Samsung', 'Galaxy A55', 'Smartphones', 'SM-001', 1500, 1999.9, 15],
      ['Fone Bluetooth', 'Cancelamento de ruído e 30 h de bateria', 'JBL', 'Tune 770NC', 'Áudio', 'AU-001', 250, 399.9, 20],
      ['Mouse Sem Fio', 'Sensor óptico de 4000 DPI', 'Logitech', 'M280', 'Periféricos', 'PE-001', 60, 99.9, 30]
    ];

    for (const [nome, descricao, marca, modelo, categoria, sku, compra, venda, estoque] of demonstracao) {
      db.run(
        `INSERT INTO produtos
           (nome, descricao, marca, modelo, categoria_id, sku,
            preco_compra, preco_venda, estoque_atual, estoque_minimo)
         VALUES (?, ?, ?, ?, (SELECT id FROM categorias WHERE nome = ?), ?, ?, ?, ?, 2)`,
        [nome, descricao, marca, modelo, categoria, sku, compra, venda, estoque]
      );
    }
  }

  salvarBanco();

  console.log('Banco de dados Tech Store inicializado!');
  console.log(
    'Tabelas: categorias, produtos, movimentacoes_estoque, vendas, itens_venda, empresas, orcamentos e itens_orcamento.'
  );
}

function getDb() {
  if (!db) {
    throw new Error('O banco de dados ainda não foi inicializado.');
  }

  return db;
}

function salvarBanco() {
  if (!db) return;

  const dados = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(dados));
}

module.exports = {
  inicializarBanco,
  getDb,
  salvarBanco
};
