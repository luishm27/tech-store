
const express = require('express');
const router = express.Router();

const { getDb, salvarBanco } = require('../config/db');
const { verificarToken } = require('../middleware/auth');

router.use(verificarToken);

function consultar(sql, parametros = []) {
  const db = getDb();
  const stmt = db.prepare(sql);

  try {
    stmt.bind(parametros);
    const resultados = [];

    while (stmt.step()) {
      resultados.push(stmt.getAsObject());
    }

    return resultados;
  } finally {
    stmt.free();
  }
}

function arredondar(valor) {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

// Criar orçamento
router.post('/', (req, res) => {
  const db = getDb();

  try {
    const {
      empresa_id,
      itens,
      desconto = 0,
      validade = null,
      observacoes = null
    } = req.body;

    const empresaId = Number(empresa_id);
    const valorDesconto = Number(desconto);

    if (!Number.isInteger(empresaId) || empresaId <= 0) {
      return res.status(400).json({
        erro: 'Selecione uma empresa válida.'
      });
    }

    if (
      !Number.isFinite(valorDesconto) ||
      valorDesconto < 0
    ) {
      return res.status(400).json({
        erro: 'Informe um desconto válido.'
      });
    }

    if (!Array.isArray(itens) || itens.length === 0) {
      return res.status(400).json({
        erro: 'Adicione pelo menos um produto ao orçamento.'
      });
    }

    if (itens.length > 100) {
      return res.status(400).json({
        erro: 'O orçamento possui itens demais.'
      });
    }

    const empresas = consultar(
      `SELECT id, razao_social
       FROM empresas
       WHERE id = ? AND ativo = 1`,
      [empresaId]
    );

    if (empresas.length === 0) {
      return res.status(404).json({
        erro: 'Empresa não encontrada ou inativa.'
      });
    }

    const agrupados = new Map();

    for (const item of itens) {
      const produtoId = Number(item.produto_id);
      const quantidade = Number(item.quantidade);

      if (
        !Number.isInteger(produtoId) ||
        produtoId <= 0 ||
        !Number.isInteger(quantidade) ||
        quantidade <= 0
      ) {
        return res.status(400).json({
          erro: 'Existe um produto ou quantidade inválida.'
        });
      }

      agrupados.set(
        produtoId,
        (agrupados.get(produtoId) || 0) + quantidade
      );
    }

    const itensValidados = [];
    let subtotal = 0;

    for (const [produtoId, quantidade] of agrupados) {
      const produtos = consultar(
        `SELECT id, nome, preco_venda
         FROM produtos
         WHERE id = ? AND ativo = 1`,
        [produtoId]
      );

      if (produtos.length === 0) {
        return res.status(404).json({
          erro: `Produto ${produtoId} não encontrado.`
        });
      }

      const produto = produtos[0];
      const preco = Number(produto.preco_venda);

      if (!Number.isFinite(preco) || preco < 0) {
        return res.status(400).json({
          erro: `Preço inválido para ${produto.nome}.`
        });
      }

      const valorItem = arredondar(preco * quantidade);

      itensValidados.push({
        produto_id: produtoId,
        produto_nome: produto.nome,
        quantidade,
        preco_unitario: preco,
        subtotal: valorItem
      });

      subtotal += valorItem;
    }

    subtotal = arredondar(subtotal);

    if (valorDesconto > subtotal) {
      return res.status(400).json({
        erro: 'O desconto não pode ser maior que o subtotal.'
      });
    }

    const total = arredondar(subtotal - valorDesconto);

    db.run('BEGIN TRANSACTION');

    db.run(
      `INSERT INTO orcamentos (
        empresa_id, status, subtotal, desconto,
        total, validade, observacoes
      ) VALUES (?, 'EM_ANALISE', ?, ?, ?, ?, ?)`,
      [
        empresaId,
        subtotal,
        valorDesconto,
        total,
        validade || null,
        observacoes || null
      ]
    );

    const orcamentoId = consultar(
      'SELECT last_insert_rowid() AS id'
    )[0].id;

    for (const item of itensValidados) {
      db.run(
        `INSERT INTO itens_orcamento (
          orcamento_id, produto_id, produto_nome,
          quantidade, preco_unitario, subtotal
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          orcamentoId,
          item.produto_id,
          item.produto_nome,
          item.quantidade,
          item.preco_unitario,
          item.subtotal
        ]
      );
    }

    db.run('COMMIT');
    salvarBanco();

    return res.status(201).json({
      mensagem: 'Orçamento criado com sucesso!',
      orcamento_id: orcamentoId,
      empresa: empresas[0].razao_social,
      status: 'EM_ANALISE',
      subtotal,
      desconto: valorDesconto,
      total,
      itens: itensValidados
    });

  } catch (erro) {
    try {
      db.run('ROLLBACK');
    } catch (_) {}

    return res.status(500).json({
      erro: 'Não foi possível criar o orçamento.',
      detalhe: erro.message
    });
  }
});

// Listar orçamentos
router.get('/', (req, res) => {
  try {
    const orcamentos = consultar(`
      SELECT
        o.id,
        o.empresa_id,
        e.razao_social,
        e.nome_fantasia,
        o.status,
        o.subtotal,
        o.desconto,
        o.total,
        o.validade,
        o.created_at,
        o.updated_at
      FROM orcamentos o
      INNER JOIN empresas e ON e.id = o.empresa_id
      ORDER BY o.id DESC
    `);

    return res.json(orcamentos);

  } catch (erro) {
    return res.status(500).json({
      erro: erro.message
    });
  }
});

// Consultar detalhes de um orçamento
router.get('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        erro: 'ID de orçamento inválido.'
      });
    }

    const resultados = consultar(
      `SELECT
        o.*,
        e.razao_social,
        e.nome_fantasia,
        e.cnpj
       FROM orcamentos o
       INNER JOIN empresas e ON e.id = o.empresa_id
       WHERE o.id = ?`,
      [id]
    );

    if (resultados.length === 0) {
      return res.status(404).json({
        erro: 'Orçamento não encontrado.'
      });
    }

    const itens = consultar(
      `SELECT *
       FROM itens_orcamento
       WHERE orcamento_id = ?
       ORDER BY id`,
      [id]
    );

    return res.json({
      ...resultados[0],
      itens
    });

  } catch (erro) {
    return res.status(500).json({
      erro: erro.message
    });
  }
});

// Aprovar ou rejeitar orçamento
router.patch('/:id/status', (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        erro: 'ID de orçamento inválido.'
      });
    }

    if (!['APROVADO', 'REJEITADO'].includes(status)) {
      return res.status(400).json({
        erro: 'Use APROVADO ou REJEITADO.'
      });
    }

    const orcamentos = consultar(
      'SELECT id, status FROM orcamentos WHERE id = ?',
      [id]
    );

    if (orcamentos.length === 0) {
      return res.status(404).json({
        erro: 'Orçamento não encontrado.'
      });
    }

    if (orcamentos[0].status !== 'EM_ANALISE') {
      return res.status(409).json({
        erro: 'Somente orçamentos em análise podem mudar de status.'
      });
    }

    const db = getDb();

    db.run(
      `UPDATE orcamentos
       SET status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, id]
    );

    salvarBanco();

    return res.json({
      mensagem: `Orçamento ${status.toLowerCase()} com sucesso.`,
      orcamento_id: id,
      status
    });

  } catch (erro) {
    return res.status(500).json({
      erro: 'Não foi possível atualizar o orçamento.',
      detalhe: erro.message
    });
  }
});

// Converter orçamento aprovado em venda
router.post('/:id/converter', (req, res) => {
  const db = getDb();

  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        erro: 'ID de orçamento inválido.'
      });
    }

    const orcamentos = consultar(
      `SELECT o.*, e.*
       FROM orcamentos o
       INNER JOIN empresas e ON e.id = o.empresa_id
       WHERE o.id = ?`,
      [id]
    );

    if (orcamentos.length === 0) {
      return res.status(404).json({
        erro: 'Orçamento não encontrado.'
      });
    }

    const orcamento = orcamentos[0];

    if (orcamento.status !== 'APROVADO') {
      return res.status(409).json({
        erro: 'Somente orçamentos aprovados podem ser convertidos.'
      });
    }

    const camposObrigatorios = [
      'email',
      'cep',
      'endereco',
      'numero',
      'bairro',
      'cidade',
      'estado'
    ];

    const camposFaltantes = camposObrigatorios.filter(
      campo => !orcamento[campo] ||
        !String(orcamento[campo]).trim()
    );

    if (camposFaltantes.length > 0) {
      return res.status(400).json({
        erro: 'Complete os dados da empresa antes de converter o orçamento.',
        campos_pendentes: camposFaltantes
      });
    }

    const itens = consultar(
      `SELECT *
       FROM itens_orcamento
       WHERE orcamento_id = ?
       ORDER BY id`,
      [id]
    );

    if (itens.length === 0) {
      return res.status(400).json({
        erro: 'O orçamento não possui produtos.'
      });
    }

    const itensValidados = [];

    // Conferir todo o estoque antes de iniciar a operação.
    for (const item of itens) {
      if (!item.produto_id) {
        return res.status(409).json({
          erro: `O produto ${item.produto_nome} não está mais disponível.`
        });
      }

      const produtos = consultar(
        `SELECT id, nome, estoque_atual
         FROM produtos
         WHERE id = ? AND ativo = 1`,
        [item.produto_id]
      );

      if (produtos.length === 0) {
        return res.status(409).json({
          erro: `O produto ${item.produto_nome} está indisponível.`
        });
      }

      const produto = produtos[0];

      if (produto.estoque_atual < item.quantidade) {
        return res.status(409).json({
          erro: `Estoque insuficiente para ${produto.nome}. Disponível: ${produto.estoque_atual}.`
        });
      }

      itensValidados.push({
        ...item,
        estoque_anterior: produto.estoque_atual
      });
    }

    db.run('BEGIN TRANSACTION');

    db.run(
      `INSERT INTO vendas (
        cliente, email, telefone, cpf, cep, endereco,
        numero, complemento, bairro, cidade, estado,
        total, status, empresa_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orcamento.razao_social,
        orcamento.email,
        orcamento.telefone || null,
        null,
        String(orcamento.cep).replace(/\D/g, ''),
        orcamento.endereco,
        String(orcamento.numero),
        orcamento.complemento || null,
        orcamento.bairro,
        orcamento.cidade,
        orcamento.estado.toUpperCase(),
        orcamento.total,
        'CONFIRMADA',
        orcamento.empresa_id
      ]
    );

    const vendaId = consultar(
      'SELECT last_insert_rowid() AS id'
    )[0].id;

    for (const item of itensValidados) {
      db.run(
        `INSERT INTO itens_venda (
          venda_id, produto_id, produto_nome,
          quantidade, preco_unitario, subtotal
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          vendaId,
          item.produto_id,
          item.produto_nome,
          item.quantidade,
          item.preco_unitario,
          item.subtotal
        ]
      );

      const novoEstoque =
        item.estoque_anterior - item.quantidade;

      db.run(
        `UPDATE produtos
         SET estoque_atual = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [novoEstoque, item.produto_id]
      );

      db.run(
        `INSERT INTO movimentacoes_estoque (
          produto_id, tipo, quantidade,
          saldo_anterior, saldo_posterior, observacao
        ) VALUES (?, 'SAIDA', ?, ?, ?, ?)`,
        [
          item.produto_id,
          item.quantidade,
          item.estoque_anterior,
          novoEstoque,
          `Orçamento #${id} - Venda #${vendaId}`
        ]
      );
    }

    db.run(
      `UPDATE orcamentos
       SET status = 'CONVERTIDO',
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [id]
    );

    db.run('COMMIT');
    salvarBanco();

    return res.status(201).json({
      mensagem: 'Orçamento convertido em venda com sucesso!',
      orcamento_id: id,
      venda_id: vendaId,
      empresa: orcamento.razao_social,
      status_venda: 'CONFIRMADA',
      total: orcamento.total,
      itens: itensValidados.map(item => ({
        produto: item.produto_nome,
        quantidade: item.quantidade,
        subtotal: item.subtotal
      }))
    });

  } catch (erro) {
    try {
      db.run('ROLLBACK');
    } catch (_) {}

    return res.status(500).json({
      erro: 'Não foi possível converter o orçamento.',
      detalhe: erro.message
    });
  }
});

module.exports = router;
