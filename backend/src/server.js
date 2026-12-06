
require('dotenv').config();

const express = require('express');
const cors = require('cors');

const {
  inicializarBanco,
  getDb
} = require('./config/db');

// Importação das rotas
const produtosRoutes = require('./routes/produtos');
const estoqueRoutes = require('./routes/estoque');
const authRoutes = require('./routes/auth');
const vendasRoutes = require('./routes/vendas');
const empresasRoutes = require('./routes/empresas');
const orcamentosRoutes = require('./routes/orcamentos');

const app = express();
const PORT = process.env.PORT || 3001;

// Configurações gerais
app.use(cors());
app.use(express.json());

// Rota principal
app.get('/', (req, res) => {
  res.json({
    mensagem: 'API Tech Store funcionando!',
    status: 'online'
  });
});

// Verificar servidor e banco de dados
app.get('/api/status', (req, res) => {
  try {
    const db = getDb();

    const resultado = db.exec(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
      ORDER BY name
    `);

    const tabelas = resultado.length
      ? resultado[0].values.map(linha => linha[0])
      : [];

    res.json({
      servidor: 'online',
      banco: 'conectado',
      totalTabelas: tabelas.length,
      tabelas
    });

  } catch (erro) {
    res.status(500).json({
      erro: erro.message
    });
  }
});

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/produtos', produtosRoutes);
app.use('/api/estoque', estoqueRoutes);
app.use('/api/vendas', vendasRoutes);
app.use('/api/empresas', empresasRoutes);
app.use('/api/orcamentos', orcamentosRoutes);

// Compatibilidade com rotas antigas
app.use('/api', produtosRoutes);

// Inicializar servidor
async function iniciarServidor() {
  try {
    if (
      !process.env.ADMIN_USER ||
      !process.env.ADMIN_PASSWORD ||
      !process.env.JWT_SECRET
    ) {
      throw new Error(
        'Configure ADMIN_USER, ADMIN_PASSWORD e JWT_SECRET no arquivo .env.'
      );
    }

    await inicializarBanco();

    app.listen(PORT, () => {
      console.log('-----------------------------------');
      console.log('TECH STORE - BACKEND');
      console.log('-----------------------------------');
      console.log(`API rodando em http://localhost:${PORT}`);
      console.log('Banco de dados conectado.');
      console.log('Autenticação administrativa configurada.');
      console.log('Rotas de vendas configuradas.');
      console.log('Rotas de empresas configuradas.');
      console.log('Rotas de orçamentos configuradas.');
      console.log('-----------------------------------');
    });

  } catch (erro) {
    console.error('Erro ao iniciar servidor:', erro.message);
    process.exit(1);
  }
}

iniciarServidor();
