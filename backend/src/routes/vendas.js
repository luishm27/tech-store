
const express = require('express');
const router = express.Router();

const { getDb, salvarBanco } = require('../config/db');
const { verificarToken } = require('../middleware/auth');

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

// Finalizar compra - rota pública para os clientes
router.post('/', (req, res) => {
  const db = getDb();

  const {
    cliente,
    email,
    telefone,
    cpf,
    cep,
    endereco,
    numero,
    complemento,
    bairro,
    cidade,
    estado,
    itens
  } = req.body;

  if (!cliente || !cliente.trim()) {
    return res.status(400).json({
      erro: 'Informe o nome do cliente.'
    });
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      erro: 'Informe um e-mail válido.'
    });
  }

  if (!cep || !endereco || !numero || !bairro || !cidade || !estado) {
    return res.status(400).json({
      erro: 'Preencha todos os campos obrigatórios do endereço.'
    });
  }

  if (!Array.isArray(itens) || itens.length === 0) {
    return res.status(400).json({
      erro: 'O carrinho está vazio.'
    });
  }

  if (itens.length > 50) {
    return res.status(400).json({
      erro: 'Quantidade excessiva de itens.'
    });
  }

  const itensAgrupados = new Map();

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
        erro: 'Existe um produto ou quantidade inválida no carrinho.'
      });
    }

    itensAgrupados.set(
      produtoId,
      (itensAgrupados.get(produtoId) || 0) + quantidade
    );
  }

  const itensValidados = [];
  let total = 0;

  try {
    // Validar todos os produtos antes de modificar o banco.
    for (const [produtoId, quantidade] of itensAgrupados) {
      const produtos = consultar(
        `SELECT id, nome, preco_venda, estoque_atual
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

      if (produto.estoque_atual < quantidade) {
        return res.status(409).json({
          erro: `Estoque insuficiente para ${produto.nome}. Disponível: ${produto.estoque_atual}.`
        });
      }

      const precoUnitario = Number(produto.preco_venda);
      const subtotal = Math.round(
        precoUnitario * quantidade * 100
      ) / 100;

      itensValidados.push({
        produtoId,
        nome: produto.nome,
        quantidade,
        precoUnitario,
        subtotal,
        estoqueAnterior: produto.estoque_atual
      });

      total += subtotal;
    }

    total = Math.round(total * 100) / 100;

    // Iniciar transação.
    db.run('BEGIN TRANSACTION');

    db.run(
      `INSERT INTO vendas (
        cliente, email, telefone, cpf, cep, endereco,
        numero, complemento, bairro, cidade, estado, total, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cliente.trim(),
        email.trim(),
        telefone || null,
        cpf || null,
        String(cep).replace(/\D/g, ''),
        endereco.trim(),
        String(numero).trim(),
        complemento || null,
        bairro.trim(),
        cidade.trim(),
        estado.trim().toUpperCase(),
        total,
        'CONFIRMADA'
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
          item.produtoId,
          item.nome,
          item.quantidade,
          item.precoUnitario,
          item.subtotal
        ]
      );

      const novoEstoque =
        item.estoqueAnterior - item.quantidade;

      db.run(
        `UPDATE produtos
         SET estoque_atual = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [novoEstoque, item.produtoId]
      );

      db.run(
        `INSERT INTO movimentacoes_estoque (
          produto_id, tipo, quantidade,
          saldo_anterior, saldo_posterior, observacao
        ) VALUES (?, 'SAIDA', ?, ?, ?, ?)`,
        [
          item.produtoId,
          item.quantidade,
          item.estoqueAnterior,
          novoEstoque,
          `Venda #${vendaId}`
        ]
      );
    }

    db.run('COMMIT');
    salvarBanco();

    return res.status(201).json({
      mensagem: 'Compra realizada com sucesso!',
      venda_id: vendaId,
      status: 'CONFIRMADA',
      total,
      itens: itensValidados.map(item => ({
        produto: item.nome,
        quantidade: item.quantidade,
        subtotal: item.subtotal
      }))
    });

  } catch (erro) {
    try {
      db.run('ROLLBACK');
    } catch (_) {}

    return res.status(500).json({
      erro: 'Não foi possível concluir a compra.',
      detalhe: erro.message
    });
  }
});

// Consultar todas as vendas - somente administrador
router.get('/', verificarToken, (req, res) => {
  try {
    const vendas = consultar(`
      SELECT
        id, cliente, email, telefone,
        total, status, created_at
      FROM vendas
      ORDER BY id DESC
    `);

    return res.json(vendas);

  } catch (erro) {
    return res.status(500).json({
      erro: erro.message
    });
  }
});

// Consultar uma venda com seus itens - somente administrador
router.get('/:id', verificarToken, (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        erro: 'ID inválido.'
      });
    }

    const vendas = consultar(
      'SELECT * FROM vendas WHERE id = ?',
      [id]
    );

    if (vendas.length === 0) {
      return res.status(404).json({
        erro: 'Venda não encontrada.'
      });
    }

    const itens = consultar(
      'SELECT * FROM itens_venda WHERE venda_id = ?',
      [id]
    );

    return res.json({
      ...vendas[0],
      itens
    });

  } catch (erro) {
    return res.status(500).json({
      erro: erro.message
    });
  }
});

// Atualizar status de uma venda - somente administrador
router.patch('/:id/status', verificarToken, (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        erro: 'ID da venda inválido.'
      });
    }

    const statusPermitidos = [
      'CONFIRMADA',
      'EM_PREPARACAO',
      'ENVIADA',
      'ENTREGUE'
    ];

    if (!statusPermitidos.includes(status)) {
      return res.status(400).json({
        erro: 'Status inválido.'
      });
    }

    const venda = consultar(
      'SELECT id FROM vendas WHERE id = ?',
      [id]
    );

    if (venda.length === 0) {
      return res.status(404).json({
        erro: 'Venda não encontrada.'
      });
    }

    const db = getDb();

    db.run(
      'UPDATE vendas SET status = ? WHERE id = ?',
      [status, id]
    );

    salvarBanco();

    return res.json({
      mensagem: 'Status da venda atualizado com sucesso.',
      venda_id: id,
      status
    });

  } catch (erro) {
    return res.status(500).json({
      erro: 'Não foi possível atualizar o status da venda.',
      detalhe: erro.message
    });
  }
});

module.exports = router;
