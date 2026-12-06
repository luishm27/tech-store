
const express = require('express');
const router = express.Router();

const { getDb, salvarBanco } = require('../config/db');
const { verificarToken } = require('../middleware/auth');

// Todas as rotas exigem autenticação administrativa
router.use(verificarToken);

// Consultar CNPJ na BrasilAPI
router.get('/cnpj/:cnpj', async (req, res) => {
  const cnpj = String(req.params.cnpj || '').replace(/\D/g, '');

  if (cnpj.length !== 14) {
    return res.status(400).json({
      erro: 'CNPJ deve conter 14 dígitos.'
    });
  }

  try {
    const resposta = await fetch(
      `https://brasilapi.com.br/api/cnpj/v1/${cnpj}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; TechStore/1.0)',
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(10000)
      }
    );

    if (resposta.status === 404 || resposta.status === 400) {
      return res.status(404).json({
        erro: 'CNPJ não encontrado.'
      });
    }

    if (!resposta.ok) {
      return res.status(502).json({
        erro: 'Serviço de consulta de CNPJ indisponível.'
      });
    }

    const dados = await resposta.json();

    return res.json({
      cnpj: dados.cnpj,
      razao_social: dados.razao_social,
      nome_fantasia: dados.nome_fantasia,
      situacao_cadastral: dados.descricao_situacao_cadastral,
      cnae: dados.cnae_fiscal_descricao,
      cep: dados.cep,
      endereco: dados.logradouro,
      numero: dados.numero,
      complemento: dados.complemento,
      bairro: dados.bairro,
      cidade: dados.municipio,
      estado: dados.uf,
      email: dados.email,
      telefone: dados.ddd_telefone_1
    });

  } catch (erro) {
    console.error('Erro ao consultar CNPJ:', erro);

    return res.status(502).json({
      erro: 'Falha ao consultar a BrasilAPI.'
    });
  }
});

// Listar empresas
router.get('/', (req, res) => {
  try {
    const db = getDb();

    const resultado = db.exec(`
      SELECT * FROM empresas
      WHERE ativo = 1
      ORDER BY id DESC
    `);

    const empresas = resultado.length
      ? resultado[0].values.map(linha => {
          const colunas = resultado[0].columns;

          return Object.fromEntries(
            colunas.map((coluna, i) => [coluna, linha[i]])
          );
        })
      : [];

    return res.json(empresas);

  } catch (erro) {
    console.error('Erro ao listar empresas:', erro);

    return res.status(500).json({
      erro: 'Erro ao listar empresas.'
    });
  }
});

// Cadastrar empresa
router.post('/', (req, res) => {
  try {
    const db = getDb();

    const {
      cnpj,
      razao_social,
      nome_fantasia,
      situacao_cadastral,
      cnae,
      email,
      telefone,
      cep,
      endereco,
      numero,
      complemento,
      bairro,
      cidade,
      estado,
      responsavel,
      observacoes
    } = req.body;

    const cnpjLimpo = String(cnpj || '').replace(/\D/g, '');

    if (cnpjLimpo.length !== 14 || !razao_social) {
      return res.status(400).json({
        erro: 'Informe um CNPJ válido e a razão social.'
      });
    }

    db.run(`
      INSERT INTO empresas (
        cnpj,
        razao_social,
        nome_fantasia,
        situacao_cadastral,
        cnae,
        email,
        telefone,
        cep,
        endereco,
        numero,
        complemento,
        bairro,
        cidade,
        estado,
        responsavel,
        observacoes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      cnpjLimpo,
      razao_social,
      nome_fantasia || '',
      situacao_cadastral || '',
      cnae || '',
      email || '',
      telefone || '',
      cep || '',
      endereco || '',
      numero || '',
      complemento || '',
      bairro || '',
      cidade || '',
      estado || '',
      responsavel || '',
      observacoes || ''
    ]);

    const resultado = db.exec(
      'SELECT last_insert_rowid() AS id'
    );

    const id = resultado[0].values[0][0];

    salvarBanco();

    return res.status(201).json({
      mensagem: 'Empresa cadastrada com sucesso.',
      id
    });

  } catch (erro) {
    if (String(erro.message).includes('UNIQUE')) {
      return res.status(409).json({
        erro: 'Este CNPJ já está cadastrado.'
      });
    }

    console.error('Erro ao cadastrar empresa:', erro);

    return res.status(500).json({
      erro: 'Erro ao cadastrar empresa.'
    });
  }
});


// Atualizar empresa cadastrada
router.patch('/:id', (req, res) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        erro: 'ID da empresa inválido.'
      });
    }

    const camposPermitidos = [
      'email',
      'telefone',
      'cep',
      'endereco',
      'numero',
      'complemento',
      'bairro',
      'cidade',
      'estado',
      'responsavel',
      'observacoes'
    ];

    const atualizacoes = Object.entries(req.body)
      .filter(([campo]) => camposPermitidos.includes(campo));

    if (atualizacoes.length === 0) {
      return res.status(400).json({
        erro: 'Informe pelo menos um campo para atualizar.'
      });
    }

    const campos = atualizacoes.map(([campo]) => `${campo} = ?`);
    const valores = atualizacoes.map(([, valor]) => valor ?? '');

    db.run(
      `UPDATE empresas SET ${campos.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND ativo = 1`,
      [...valores, id]
    );

    const resultado = db.exec(
      'SELECT * FROM empresas WHERE id = ? AND ativo = 1',
      [id]
    );

    if (!resultado.length || !resultado[0].values.length) {
      return res.status(404).json({
        erro: 'Empresa não encontrada ou inativa.'
      });
    }

    salvarBanco();

    const colunas = resultado[0].columns;
    const empresa = Object.fromEntries(
      colunas.map((coluna, i) => [
        coluna,
        resultado[0].values[0][i]
      ])
    );

    return res.json({
      mensagem: 'Empresa atualizada com sucesso.',
      empresa
    });

  } catch (erro) {
    console.error('Erro ao atualizar empresa:', erro);

    return res.status(500).json({
      erro: 'Erro ao atualizar empresa.'
    });
  }
});

module.exports = router;
