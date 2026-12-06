
import { useEffect, useState } from 'react'
import './Admin.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'

const empresaInicial = {
  cnpj: '',
  razao_social: '',
  nome_fantasia: '',
  situacao_cadastral: '',
  cnae: '',
  email: '',
  telefone: '',
  cep: '',
  endereco: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  estado: '',
  responsavel: '',
  observacoes: ''
}

const produtoInicial = {
  nome: '',
  descricao: '',
  marca: '',
  modelo: '',
  categoria_id: '',
  sku: '',
  preco_compra: '0',
  preco_venda: '',
  estoque_minimo: '2',
  imagem_url: ''
}

const movimentoInicial = {
  produto_id: '',
  tipo: 'ENTRADA',
  quantidade: '',
  observacao: ''
}

const orcamentoInicial = {
  empresa_id: '',
  desconto: '0',
  validade: '',
  observacoes: '',
  itens: [{ produto_id: '', quantidade: '1' }]
}

function Admin({ onVoltar, token }) {
  const [aba, setAba] = useState('dashboard')

  const [produtos, setProdutos] = useState([])
  const [estoque, setEstoque] = useState([])
  const [movimentacoes, setMovimentacoes] = useState([])
  const [categorias, setCategorias] = useState([])
  const [vendas, setVendas] = useState([])
  const [empresas, setEmpresas] = useState([])
  const [orcamentos, setOrcamentos] = useState([])

  const [vendaSelecionada, setVendaSelecionada] = useState(null)
  const [orcamentoSelecionado, setOrcamentoSelecionado] = useState(null)

  const [mostrarFormularioOrcamento, setMostrarFormularioOrcamento] = useState(false)

  const [carregando, setCarregando] = useState(true)
  const [carregandoDetalhes, setCarregandoDetalhes] = useState(false)
  const [carregandoOrcamento, setCarregandoOrcamento] = useState(false)
  const [atualizandoStatus, setAtualizandoStatus] = useState(false)
  const [processandoOrcamento, setProcessandoOrcamento] = useState(false)
  const [consultandoCnpj, setConsultandoCnpj] = useState(false)
  const [salvandoEmpresa, setSalvandoEmpresa] = useState(false)
  const [salvandoOrcamento, setSalvandoOrcamento] = useState(false)

  const [erro, setErro] = useState('')
  const [mensagem, setMensagem] = useState('')

  const [novoProduto, setNovoProduto] = useState(produtoInicial)
  const [movimento, setMovimento] = useState(movimentoInicial)
  const [novaEmpresa, setNovaEmpresa] = useState(empresaInicial)
  const [novoOrcamento, setNovoOrcamento] = useState(orcamentoInicial)

  async function requisicao(url, opcoes = {}) {
    const resposta = await fetch(`${API}${url}`, {
      ...opcoes,
      headers: {
        'Content-Type': 'application/json',
        ...opcoes.headers,
        Authorization: `Bearer ${token}`
      }
    })

    const dados = await resposta.json().catch(() => ({}))

    if (resposta.status === 401) {
      onVoltar()
      throw new Error('Sua sessão expirou. Faça login novamente.')
    }

    if (!resposta.ok) {
      throw new Error(dados.erro || dados.mensagem || 'Erro na operação.')
    }

    return dados
  }

  function lista(dados) {
    if (Array.isArray(dados)) return dados
    if (Array.isArray(dados?.value)) return dados.value
    return []
  }

  async function carregarDados() {
    try {
      setCarregando(true)
      setErro('')

      const [p, e, m, c, v, emp, orc] = await Promise.all([
        requisicao('/api/produtos'),
        requisicao('/api/estoque'),
        requisicao('/api/estoque/movimentacoes'),
        requisicao('/api/categorias'),
        requisicao('/api/vendas'),
        requisicao('/api/empresas'),
        requisicao('/api/orcamentos')
      ])

      setProdutos(lista(p))
      setEstoque(lista(e))
      setMovimentacoes(lista(m))
      setCategorias(lista(c))
      setVendas(lista(v))
      setEmpresas(lista(emp))
      setOrcamentos(lista(orc))
    } catch (error) {
      setErro(error.message)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregarDados()
  }, [])

  function atualizarProduto(campo, valor) {
    setNovoProduto(atual => ({ ...atual, [campo]: valor }))
  }

  function atualizarMovimento(campo, valor) {
    setMovimento(atual => ({ ...atual, [campo]: valor }))
  }

  function atualizarEmpresa(campo, valor) {
    setNovaEmpresa(atual => ({ ...atual, [campo]: valor }))
  }

  async function cadastrarProduto(evento) {
    evento.preventDefault()
    setMensagem('')
    setErro('')

    try {
      const dados = {
        ...novoProduto,
        categoria_id: Number(novoProduto.categoria_id),
        preco_compra: Number(novoProduto.preco_compra),
        preco_venda: Number(novoProduto.preco_venda),
        estoque_minimo: Number(novoProduto.estoque_minimo)
      }

      await requisicao('/api/produtos', {
        method: 'POST',
        body: JSON.stringify(dados)
      })

      setMensagem('Produto cadastrado com sucesso! Estoque inicial: zero.')
      setNovoProduto({ ...produtoInicial })
      await carregarDados()
    } catch (error) {
      setErro(error.message)
    }
  }

  async function registrarMovimento(evento) {
    evento.preventDefault()
    setMensagem('')
    setErro('')

    try {
      await requisicao(
        `/api/estoque/${movimento.produto_id}/movimentacoes`,
        {
          method: 'POST',
          body: JSON.stringify({
            tipo: movimento.tipo,
            quantidade: Number(movimento.quantidade),
            observacao: movimento.observacao
          })
        }
      )

      setMensagem('Movimentação registrada com sucesso!')
      setMovimento({ ...movimentoInicial })
      await carregarDados()
    } catch (error) {
      setErro(error.message)
    }
  }

  function limparCnpj(valor) {
    return String(valor || '').replace(/\D/g, '')
  }

  function formatarCnpj(valor) {
    const numeros = limparCnpj(valor).slice(0, 14)

    return numeros
      .replace(/^(\d{2})(\d)/, '$1.$2')
      .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1/$2')
      .replace(/(\d{4})(\d)/, '$1-$2')
  }

  async function consultarCnpj() {
    const cnpj = limparCnpj(novaEmpresa.cnpj)

    setMensagem('')
    setErro('')

    if (cnpj.length !== 14) {
      setErro('Informe um CNPJ com 14 números.')
      return
    }

    try {
      setConsultandoCnpj(true)

      const dados = await requisicao(`/api/empresas/cnpj/${cnpj}`)

      setNovaEmpresa(atual => ({
        ...atual,
        ...dados,
        cnpj: formatarCnpj(dados.cnpj || cnpj),
        responsavel: atual.responsavel,
        observacoes: atual.observacoes
      }))

      setMensagem('Dados da empresa encontrados. Confira as informações antes de cadastrar.')
    } catch (error) {
      setErro(error.message)
    } finally {
      setConsultandoCnpj(false)
    }
  }

  async function cadastrarEmpresa(evento) {
    evento.preventDefault()
    setMensagem('')
    setErro('')

    const cnpj = limparCnpj(novaEmpresa.cnpj)

    if (cnpj.length !== 14) {
      setErro('O CNPJ deve conter 14 números.')
      return
    }

    if (!novaEmpresa.razao_social.trim()) {
      setErro('Informe a razão social da empresa.')
      return
    }

    try {
      setSalvandoEmpresa(true)

      await requisicao('/api/empresas', {
        method: 'POST',
        body: JSON.stringify({ ...novaEmpresa, cnpj })
      })

      setNovaEmpresa({ ...empresaInicial })
      setMensagem('Empresa cadastrada com sucesso!')
      await carregarDados()
      setAba('empresas')
    } catch (error) {
      setErro(error.message)
    } finally {
      setSalvandoEmpresa(false)
    }
  }

  async function abrirDetalhesVenda(id) {
    try {
      setErro('')
      setMensagem('')
      setCarregandoDetalhes(true)

      const dados = await requisicao(`/api/vendas/${id}`)
      setVendaSelecionada(dados)
    } catch (error) {
      setErro(error.message)
    } finally {
      setCarregandoDetalhes(false)
    }
  }

  async function atualizarStatusVenda(evento) {
    const novoStatus = evento.target.value
    if (!vendaSelecionada) return

    try {
      setErro('')
      setMensagem('')
      setAtualizandoStatus(true)

      await requisicao(`/api/vendas/${vendaSelecionada.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: novoStatus })
      })

      setMensagem('Status do pedido atualizado com sucesso!')
      await carregarDados()
      await abrirDetalhesVenda(vendaSelecionada.id)
    } catch (error) {
      setErro(error.message)
    } finally {
      setAtualizandoStatus(false)
    }
  }

  function fecharDetalhesVenda() {
    setVendaSelecionada(null)
  }

  // FUNÇÕES DE ORÇAMENTOS

  function abrirNovoOrcamento() {
    setOrcamentoSelecionado(null)
    setNovoOrcamento({
      ...orcamentoInicial,
      itens: [{ produto_id: '', quantidade: '1' }]
    })
    setMostrarFormularioOrcamento(true)
    setMensagem('')
    setErro('')
  }

  function atualizarOrcamento(campo, valor) {
    setNovoOrcamento(atual => ({
      ...atual,
      [campo]: valor
    }))
  }

  function atualizarItemOrcamento(indice, campo, valor) {
    setNovoOrcamento(atual => ({
      ...atual,
      itens: atual.itens.map((item, i) =>
        i === indice ? { ...item, [campo]: valor } : item
      )
    }))
  }

  function adicionarItemOrcamento() {
    setNovoOrcamento(atual => ({
      ...atual,
      itens: [
        ...atual.itens,
        { produto_id: '', quantidade: '1' }
      ]
    }))
  }

  function removerItemOrcamento(indice) {
    setNovoOrcamento(atual => ({
      ...atual,
      itens: atual.itens.filter((_, i) => i !== indice)
    }))
  }

  async function cadastrarOrcamento(evento) {
    evento.preventDefault()
    setMensagem('')
    setErro('')

    if (!novoOrcamento.empresa_id) {
      setErro('Selecione uma empresa para o orçamento.')
      return
    }

    if (
      novoOrcamento.itens.length === 0 ||
      novoOrcamento.itens.some(
        item => !item.produto_id || Number(item.quantidade) < 1
      )
    ) {
      setErro('Selecione os produtos e informe quantidades válidas.')
      return
    }

    if (Number(novoOrcamento.desconto) < 0) {
      setErro('O desconto não pode ser negativo.')
      return
    }

    try {
      setSalvandoOrcamento(true)

      const dados = {
        empresa_id: Number(novoOrcamento.empresa_id),
        desconto: Number(novoOrcamento.desconto || 0),
        validade: novoOrcamento.validade || null,
        observacoes: novoOrcamento.observacoes,
        itens: novoOrcamento.itens.map(item => ({
          produto_id: Number(item.produto_id),
          quantidade: Number(item.quantidade)
        }))
      }

      await requisicao('/api/orcamentos', {
        method: 'POST',
        body: JSON.stringify(dados)
      })

      setMostrarFormularioOrcamento(false)
      setNovoOrcamento({
        ...orcamentoInicial,
        itens: [{ produto_id: '', quantidade: '1' }]
      })

      setMensagem('Orçamento cadastrado com sucesso!')
      await carregarDados()
    } catch (error) {
      setErro(error.message)
    } finally {
      setSalvandoOrcamento(false)
    }
  }

  async function abrirDetalhesOrcamento(id) {
    try {
      setErro('')
      setMensagem('')
      setMostrarFormularioOrcamento(false)
      setCarregandoOrcamento(true)

      const dados = await requisicao(`/api/orcamentos/${id}`)
      setOrcamentoSelecionado(dados)
    } catch (error) {
      setErro(error.message)
    } finally {
      setCarregandoOrcamento(false)
    }
  }

  function fecharDetalhesOrcamento() {
    setOrcamentoSelecionado(null)
  }

  async function atualizarStatusOrcamento(status) {
    if (!orcamentoSelecionado) return

    const acao = status === 'APROVADO' ? 'aprovar' : 'rejeitar'

    if (!window.confirm(`Deseja realmente ${acao} o orçamento #${orcamentoSelecionado.id}?`)) {
      return
    }

    try {
      setErro('')
      setMensagem('')
      setProcessandoOrcamento(true)

      await requisicao(`/api/orcamentos/${orcamentoSelecionado.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      })

      setMensagem(
        status === 'APROVADO'
          ? 'Orçamento aprovado com sucesso!'
          : 'Orçamento rejeitado com sucesso!'
      )

      await carregarDados()
      await abrirDetalhesOrcamento(orcamentoSelecionado.id)
    } catch (error) {
      setErro(error.message)
    } finally {
      setProcessandoOrcamento(false)
    }
  }

  async function converterOrcamento() {
    if (!orcamentoSelecionado) return

    const confirmar = window.confirm(
      `Converter o orçamento #${orcamentoSelecionado.id} em venda? Essa operação registrará a venda e dará baixa no estoque.`
    )

    if (!confirmar) return

    try {
      setErro('')
      setMensagem('')
      setProcessandoOrcamento(true)

      const resultado = await requisicao(
        `/api/orcamentos/${orcamentoSelecionado.id}/converter`,
        { method: 'POST' }
      )

      setMensagem(
        `Orçamento convertido em venda com sucesso! Venda nº ${resultado.venda_id}.`
      )

      setOrcamentoSelecionado(null)
      await carregarDados()
    } catch (error) {
      setErro(error.message)
    } finally {
      setProcessandoOrcamento(false)
    }
  }

  const totalUnidades = estoque.reduce(
    (total, produto) => total + Number(produto.estoque_atual || 0),
    0
  )

  const estoqueBaixo = estoque.filter(
    produto => Number(produto.estoque_atual) <= Number(produto.estoque_minimo)
  ).length

  const faturamentoTotal = vendas.reduce(
    (total, venda) => total + Number(venda.total || 0),
    0
  )

  const formatarPreco = valor =>
    Number(valor || 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    })

  const formatarData = data => {
    if (!data) return '-'

    const texto = String(data)
    const convertida = new Date(texto.replace(' ', 'T'))

    return Number.isNaN(convertida.getTime())
      ? texto
      : convertida.toLocaleString('pt-BR')
  }

  const menu = [
    { id: 'dashboard', nome: 'Dashboard', icone: '▦' },
    { id: 'produtos', nome: 'Produtos', icone: '□' },
    { id: 'estoque', nome: 'Estoque', icone: '▤' },
    { id: 'movimentacoes', nome: 'Movimentações', icone: '↔' },
    { id: 'vendas', nome: 'Vendas', icone: '🛒' },
    { id: 'empresas', nome: 'Empresas', icone: '▣' },
    { id: 'orcamentos', nome: 'Orçamentos', icone: '▧' }
  ]

  function nomeStatus(status) {
    const nomes = {
      CONFIRMADA: 'Confirmada',
      EM_PREPARACAO: 'Em preparação',
      ENVIADA: 'Enviada',
      ENTREGUE: 'Entregue'
    }

    return nomes[status] || status || '-'
  }

  function classeStatus(status) {
    const classes = {
      CONFIRMADA: 'confirmada',
      EM_PREPARACAO: 'preparacao',
      ENVIADA: 'enviada',
      ENTREGUE: 'entregue'
    }

    return classes[status] || ''
  }

  function enderecoVenda(venda) {
    const partes = [
      venda.endereco,
      venda.numero,
      venda.complemento,
      venda.bairro,
      venda.cidade,
      venda.estado,
      venda.cep
    ].filter(Boolean)

    return partes.length > 0 ? partes.join(', ') : 'Endereço não informado'
  }

  const nomeAba = menu.find(item => item.id === aba)?.nome || 'Dashboard'

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <a
          className="admin-logo"
          href="#"
          onClick={evento => evento.preventDefault()}
        >
          TECH<span>STORE</span>
          <small>PAINEL ADMINISTRATIVO</small>
        </a>

        <div className="admin-menu-titulo">MENU PRINCIPAL</div>

        {menu.map(item => (
          <button
            key={item.id}
            type="button"
            className={`admin-menu-item ${aba === item.id ? 'ativo' : ''}`}
            onClick={() => {
              setAba(item.id)
              setMensagem('')
              setErro('')
              setVendaSelecionada(null)
              setOrcamentoSelecionado(null)
              setMostrarFormularioOrcamento(false)
            }}
          >
            <span>{item.icone}</span>
            {item.nome}
          </button>
        ))}

        <div className="admin-sidebar-rodape">
          <button className="admin-voltar" type="button" onClick={onVoltar}>
            ← Sair do painel
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <div>
            <span className="admin-breadcrumb">
              Administração / {nomeAba}
            </span>
            <h1>{nomeAba}</h1>
            <p>Gerencie sua loja TECH STORE.</p>
          </div>

          <button
            className="admin-atualizar"
            type="button"
            onClick={carregarDados}
          >
            ↻ Atualizar dados
          </button>
        </header>

        {mensagem && <div className="admin-sucesso">{mensagem}</div>}

        {erro && (
          <div className="admin-erro">
            {erro}
            <button type="button" onClick={carregarDados}>
              Tentar novamente
            </button>
          </div>
        )}

        {carregando ? (
          <div className="admin-mensagem">Carregando informações...</div>
        ) : (
          <>
            {aba === 'dashboard' && (
              <>
                <section className="admin-indicadores">
                  <CardIndicador titulo="Produtos cadastrados" valor={produtos.length} descricao="Produtos no catálogo" icone="□" cor="azul" />
                  <CardIndicador titulo="Unidades em estoque" valor={totalUnidades} descricao="Unidades disponíveis" icone="▣" cor="verde" />
                  <CardIndicador titulo="Estoque baixo" valor={estoqueBaixo} descricao="Produtos no mínimo ou abaixo" icone="!" cor="amarelo" />
                  <CardIndicador titulo="Movimentações" valor={movimentacoes.length} descricao="Registros no histórico" icone="↔" cor="roxo" />
                  <CardIndicador titulo="Pedidos realizados" valor={vendas.length} descricao="Pedidos registrados" icone="🛒" cor="azul" />
                  <CardIndicador titulo="Faturamento registrado" valor={formatarPreco(faturamentoTotal)} descricao="Valor total dos pedidos" icone="R$" cor="verde" />
                  <CardIndicador titulo="Empresas cadastradas" valor={empresas.length} descricao="Clientes empresariais ativos" icone="▣" cor="roxo" />
                  <CardIndicador titulo="Orçamentos" valor={orcamentos.length} descricao="Orçamentos empresariais" icone="▧" cor="azul" />
                </section>

                <section className="admin-painel">
                  <h2>Posição do estoque</h2>
                  <p>Quantidade disponível por produto</p>
                  <TabelaEstoque estoque={estoque} />
                </section>

                <section className="admin-painel">
                  <h2>Movimentações recentes</h2>
                  <p>Últimas operações registradas</p>
                  <TabelaMovimentacoes movimentacoes={movimentacoes.slice(0, 5)} formatarData={formatarData} />
                </section>

                <section className="admin-painel">
                  <div className="admin-secao-topo">
                    <div>
                      <h2>Pedidos recentes</h2>
                      <p>Últimas compras realizadas na loja</p>
                    </div>
                    <button className="admin-atualizar" type="button" onClick={() => setAba('vendas')}>
                      Ver todas as vendas
                    </button>
                  </div>

                  <TabelaVendas
                    vendas={vendas.slice(0, 5)}
                    formatarPreco={formatarPreco}
                    formatarData={formatarData}
                    nomeStatus={nomeStatus}
                    classeStatus={classeStatus}
                    abrirDetalhesVenda={abrirDetalhesVenda}
                  />
                </section>
              </>
            )}

            {aba === 'produtos' && (
              <>
                <section className="admin-painel">
                  <h2>Cadastrar produto</h2>
                  <p>Preencha os dados do novo produto</p>

                  <form className="admin-formulario" onSubmit={cadastrarProduto}>
                    <label>
                      Nome *
                      <input value={novoProduto.nome} onChange={e => atualizarProduto('nome', e.target.value)} required />
                    </label>

                    <label>
                      SKU *
                      <input value={novoProduto.sku} onChange={e => atualizarProduto('sku', e.target.value)} required />
                    </label>

                    <label>
                      Marca
                      <input value={novoProduto.marca} onChange={e => atualizarProduto('marca', e.target.value)} />
                    </label>

                    <label>
                      Modelo
                      <input value={novoProduto.modelo} onChange={e => atualizarProduto('modelo', e.target.value)} />
                    </label>

                    <label>
                      Categoria *
                      <select value={novoProduto.categoria_id} onChange={e => atualizarProduto('categoria_id', e.target.value)} required>
                        <option value="">Selecione</option>
                        {categorias.map(categoria => (
                          <option key={categoria.id} value={categoria.id}>{categoria.nome}</option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Preço de compra
                      <input type="number" min="0" step="0.01" value={novoProduto.preco_compra} onChange={e => atualizarProduto('preco_compra', e.target.value)} />
                    </label>

                    <label>
                      Preço de venda *
                      <input type="number" min="0" step="0.01" value={novoProduto.preco_venda} onChange={e => atualizarProduto('preco_venda', e.target.value)} required />
                    </label>

                    <label>
                      Estoque mínimo
                      <input type="number" min="0" step="1" value={novoProduto.estoque_minimo} onChange={e => atualizarProduto('estoque_minimo', e.target.value)} />
                    </label>

                    <label className="admin-campo-completo">
                      Descrição
                      <textarea value={novoProduto.descricao} onChange={e => atualizarProduto('descricao', e.target.value)} />
                    </label>

                    <label className="admin-campo-completo">
                      URL da imagem
                      <input value={novoProduto.imagem_url} onChange={e => atualizarProduto('imagem_url', e.target.value)} />
                    </label>

                    <p className="admin-aviso admin-campo-completo">
                      O produto será cadastrado com estoque inicial zero. Utilize a seção Estoque para adicionar unidades.
                    </p>

                    <button className="admin-botao-principal admin-campo-completo" type="submit">
                      + Cadastrar produto
                    </button>
                  </form>
                </section>

                <section className="admin-painel">
                  <h2>Produtos cadastrados</h2>
                  <p>{produtos.length} produtos no catálogo</p>

                  <div className="admin-tabela-scroll">
                    <table className="admin-tabela">
                      <thead>
                        <tr><th>Produto</th><th>SKU</th><th>Marca</th><th>Categoria</th><th>Preço</th></tr>
                      </thead>
                      <tbody>
                        {produtos.map(produto => (
                          <tr key={produto.id}>
                            <td><strong>{produto.nome}</strong></td>
                            <td>{produto.sku}</td>
                            <td>{produto.marca}</td>
                            <td>{produto.categoria}</td>
                            <td>{formatarPreco(produto.preco_venda)}</td>
                          </tr>
                        ))}
                        {produtos.length === 0 && <tr><td colSpan="5">Nenhum produto cadastrado.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}

            {aba === 'estoque' && (
              <>
                <section className="admin-painel">
                  <h2>Registrar movimentação</h2>
                  <p>Registre entradas, saídas ou ajustes de quantidade</p>

                  <form className="admin-formulario" onSubmit={registrarMovimento}>
                    <label className="admin-campo-completo">
                      Produto *
                      <select value={movimento.produto_id} onChange={e => atualizarMovimento('produto_id', e.target.value)} required>
                        <option value="">Selecione um produto</option>
                        {estoque.map(produto => (
                          <option key={produto.id} value={produto.id}>
                            {produto.nome} — Estoque: {produto.estoque_atual}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Operação
                      <select value={movimento.tipo} onChange={e => atualizarMovimento('tipo', e.target.value)}>
                        <option value="ENTRADA">Entrada</option>
                        <option value="SAIDA">Saída</option>
                        <option value="AJUSTE">Ajuste</option>
                      </select>
                    </label>

                    <label>
                      Quantidade *
                      <input type="number" min="0" step="1" value={movimento.quantidade} onChange={e => atualizarMovimento('quantidade', e.target.value)} required />
                      <small>No ajuste, informe o saldo final desejado.</small>
                    </label>

                    <label className="admin-campo-completo">
                      Observação
                      <textarea value={movimento.observacao} onChange={e => atualizarMovimento('observacao', e.target.value)} />
                    </label>

                    <button className="admin-botao-principal admin-campo-completo" type="submit">
                      Registrar movimentação
                    </button>
                  </form>
                </section>

                <section className="admin-painel">
                  <h2>Estoque atual</h2>
                  <p>Quantidade disponível por produto</p>
                  <TabelaEstoque estoque={estoque} />
                </section>
              </>
            )}

            {aba === 'movimentacoes' && (
              <section className="admin-painel">
                <h2>Histórico de movimentações</h2>
                <p>{movimentacoes.length} operações registradas</p>
                <TabelaMovimentacoes movimentacoes={movimentacoes} formatarData={formatarData} />
              </section>
            )}

            {aba === 'vendas' && (
              <>
                <section className="admin-indicadores">
                  <CardIndicador titulo="Total de pedidos" valor={vendas.length} descricao="Pedidos registrados" icone="🛒" cor="azul" />
                  <CardIndicador titulo="Faturamento total" valor={formatarPreco(faturamentoTotal)} descricao="Soma dos pedidos" icone="R$" cor="verde" />
                  <CardIndicador titulo="Em preparação" valor={vendas.filter(v => v.status === 'EM_PREPARACAO').length} descricao="Pedidos em andamento" icone="↻" cor="amarelo" />
                  <CardIndicador titulo="Entregues" valor={vendas.filter(v => v.status === 'ENTREGUE').length} descricao="Pedidos finalizados" icone="✓" cor="roxo" />
                </section>

                {vendaSelecionada ? (
                  <section className="admin-painel">
                    <div className="admin-secao-topo">
                      <div>
                        <h2>Detalhes do pedido #{vendaSelecionada.id}</h2>
                        <p>Informações completas da compra</p>
                      </div>
                      <button className="admin-atualizar" type="button" onClick={fecharDetalhesVenda}>
                        ← Voltar para vendas
                      </button>
                    </div>

                    {carregandoDetalhes ? (
                      <p className="admin-mensagem">Carregando detalhes do pedido...</p>
                    ) : (
                      <>
                        <div className="admin-detalhes-grid">
                          <div>
                            <h3>Dados do cliente</h3>
                            <p><strong>Nome:</strong> {vendaSelecionada.cliente || '-'}</p>
                            <p><strong>E-mail:</strong> {vendaSelecionada.email || '-'}</p>
                            <p><strong>Telefone:</strong> {vendaSelecionada.telefone || '-'}</p>
                            {vendaSelecionada.cpf && <p><strong>CPF:</strong> {vendaSelecionada.cpf}</p>}
                          </div>

                          <div>
                            <h3>Entrega</h3>
                            <p>{enderecoVenda(vendaSelecionada)}</p>
                          </div>

                          <div>
                            <h3>Informações do pedido</h3>
                            <p><strong>Data:</strong> {formatarData(vendaSelecionada.created_at)}</p>
                            <p><strong>Status atual:</strong> {nomeStatus(vendaSelecionada.status)}</p>
                            <p><strong>Total:</strong> {formatarPreco(vendaSelecionada.total)}</p>
                          </div>
                        </div>

                        <div className="admin-painel-interno">
                          <h3>Produtos do pedido</h3>
                          <div className="admin-tabela-scroll">
                            <table className="admin-tabela">
                              <thead>
                                <tr><th>Produto</th><th>Quantidade</th><th>Preço unitário</th><th>Subtotal</th></tr>
                              </thead>
                              <tbody>
                                {(vendaSelecionada.itens || []).map((item, indice) => (
                                  <tr key={item.id || indice}>
                                    <td><strong>{item.produto_nome || item.nome || '-'}</strong></td>
                                    <td>{item.quantidade}</td>
                                    <td>{formatarPreco(item.preco_unitario)}</td>
                                    <td>{formatarPreco(item.subtotal)}</td>
                                  </tr>
                                ))}
                                {(!vendaSelecionada.itens || vendaSelecionada.itens.length === 0) && (
                                  <tr><td colSpan="4">Nenhum item encontrado neste pedido.</td></tr>
                                )}
                              </tbody>
                            </table>
                          </div>

                          <div className="admin-total-venda">
                            Total do pedido:
                            <strong>{formatarPreco(vendaSelecionada.total)}</strong>
                          </div>
                        </div>

                        <div className="admin-atualizar-status">
                          <label>
                            Atualizar status do pedido
                            <select
                              value={vendaSelecionada.status || 'CONFIRMADA'}
                              onChange={atualizarStatusVenda}
                              disabled={atualizandoStatus}
                            >
                              <option value="CONFIRMADA">Confirmada</option>
                              <option value="EM_PREPARACAO">Em preparação</option>
                              <option value="ENVIADA">Enviada</option>
                              <option value="ENTREGUE">Entregue</option>
                            </select>
                          </label>
                          {atualizandoStatus && <small>Atualizando status...</small>}
                        </div>
                      </>
                    )}
                  </section>
                ) : (
                  <section className="admin-painel">
                    <h2>Pedidos realizados</h2>
                    <p>{vendas.length} pedidos encontrados</p>
                    <TabelaVendas
                      vendas={vendas}
                      formatarPreco={formatarPreco}
                      formatarData={formatarData}
                      nomeStatus={nomeStatus}
                      classeStatus={classeStatus}
                      abrirDetalhesVenda={abrirDetalhesVenda}
                    />
                  </section>
                )}
              </>
            )}

            {aba === 'empresas' && (
              <>
                <section className="admin-indicadores">
                  <CardIndicador titulo="Empresas cadastradas" valor={empresas.length} descricao="Clientes empresariais ativos" icone="▣" cor="azul" />
                </section>

                <section className="admin-painel">
                  <h2>Cadastrar empresa</h2>
                  <p>Informe o CNPJ para consultar os dados e preencher o cadastro.</p>

                  <form className="admin-formulario" onSubmit={cadastrarEmpresa}>
                    <div className="admin-cnpj-linha admin-campo-completo">
                      <label>
                        CNPJ *
                        <input
                          value={novaEmpresa.cnpj}
                          onChange={e => atualizarEmpresa('cnpj', formatarCnpj(e.target.value))}
                          placeholder="00.000.000/0000-00"
                          maxLength="18"
                          required
                        />
                      </label>

                      <button type="button" className="admin-botao-secundario" onClick={consultarCnpj} disabled={consultandoCnpj}>
                        {consultandoCnpj ? 'Consultando...' : 'Consultar CNPJ'}
                      </button>
                    </div>

                    <label>Razão social *<input value={novaEmpresa.razao_social} onChange={e => atualizarEmpresa('razao_social', e.target.value)} required /></label>
                    <label>Nome fantasia<input value={novaEmpresa.nome_fantasia} onChange={e => atualizarEmpresa('nome_fantasia', e.target.value)} /></label>
                    <label>Situação cadastral<input value={novaEmpresa.situacao_cadastral} onChange={e => atualizarEmpresa('situacao_cadastral', e.target.value)} /></label>
                    <label>CNAE<input value={novaEmpresa.cnae} onChange={e => atualizarEmpresa('cnae', e.target.value)} /></label>
                    <label>E-mail<input type="email" value={novaEmpresa.email} onChange={e => atualizarEmpresa('email', e.target.value)} /></label>
                    <label>Telefone<input value={novaEmpresa.telefone} onChange={e => atualizarEmpresa('telefone', e.target.value)} /></label>
                    <label>CEP<input value={novaEmpresa.cep} onChange={e => atualizarEmpresa('cep', e.target.value)} /></label>
                    <label>Endereço<input value={novaEmpresa.endereco} onChange={e => atualizarEmpresa('endereco', e.target.value)} /></label>
                    <label>Número<input value={novaEmpresa.numero} onChange={e => atualizarEmpresa('numero', e.target.value)} /></label>
                    <label>Complemento<input value={novaEmpresa.complemento} onChange={e => atualizarEmpresa('complemento', e.target.value)} /></label>
                    <label>Bairro<input value={novaEmpresa.bairro} onChange={e => atualizarEmpresa('bairro', e.target.value)} /></label>
                    <label>Cidade<input value={novaEmpresa.cidade} onChange={e => atualizarEmpresa('cidade', e.target.value)} /></label>
                    <label>Estado<input value={novaEmpresa.estado} onChange={e => atualizarEmpresa('estado', e.target.value)} maxLength="2" /></label>
                    <label>Responsável pela empresa<input value={novaEmpresa.responsavel} onChange={e => atualizarEmpresa('responsavel', e.target.value)} /></label>

                    <label className="admin-campo-completo">
                      Observações
                      <textarea
                        value={novaEmpresa.observacoes}
                        onChange={e => atualizarEmpresa('observacoes', e.target.value)}
                        placeholder="Informações adicionais sobre a empresa..."
                      />
                    </label>

                    <p className="admin-aviso admin-campo-completo">
                      A consulta do CNPJ preenche os dados disponíveis na BrasilAPI. Confira as informações antes de salvar.
                    </p>

                    <button className="admin-botao-principal admin-campo-completo" type="submit" disabled={salvandoEmpresa}>
                      {salvandoEmpresa ? 'Salvando empresa...' : '+ Cadastrar empresa'}
                    </button>
                  </form>
                </section>

                <section className="admin-painel">
                  <h2>Empresas cadastradas</h2>
                  <p>{empresas.length} empresas encontradas</p>

                  {empresas.length === 0 ? (
                    <p className="admin-vazio">Nenhuma empresa cadastrada até o momento.</p>
                  ) : (
                    <div className="admin-tabela-scroll">
                      <table className="admin-tabela">
                        <thead>
                          <tr><th>Razão social</th><th>Nome fantasia</th><th>CNPJ</th><th>Cidade</th><th>Estado</th><th>Telefone</th><th>E-mail</th></tr>
                        </thead>
                        <tbody>
                          {empresas.map(empresa => (
                            <tr key={empresa.id}>
                              <td><strong>{empresa.razao_social}</strong></td>
                              <td>{empresa.nome_fantasia || '-'}</td>
                              <td>{formatarCnpj(empresa.cnpj)}</td>
                              <td>{empresa.cidade || '-'}</td>
                              <td>{empresa.estado || '-'}</td>
                              <td>{empresa.telefone || '-'}</td>
                              <td>{empresa.email || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}

            {aba === 'orcamentos' && (
              <>
                <section className="admin-indicadores">
                  <CardIndicador titulo="Total de orçamentos" valor={orcamentos.length} descricao="Orçamentos registrados" icone="▧" cor="azul" />
                  <CardIndicador titulo="Em análise" valor={orcamentos.filter(o => o.status === 'EM_ANALISE').length} descricao="Aguardando decisão" icone="↻" cor="amarelo" />
                  <CardIndicador titulo="Aprovados" valor={orcamentos.filter(o => o.status === 'APROVADO').length} descricao="Prontos para conversão" icone="✓" cor="verde" />
                  <CardIndicador titulo="Convertidos" valor={orcamentos.filter(o => o.status === 'CONVERTIDO').length} descricao="Transformados em vendas" icone="R$" cor="roxo" />
                </section>

                <section className="admin-painel">
                  {mostrarFormularioOrcamento ? (
                    <>
                      <div className="admin-secao-topo">
                        <div>
                          <h2>Novo orçamento empresarial</h2>
                          <p>Preencha os dados e adicione os produtos solicitados</p>
                        </div>
                        <button className="admin-atualizar" type="button" onClick={() => setMostrarFormularioOrcamento(false)}>
                          ← Voltar para orçamentos
                        </button>
                      </div>

                      {empresas.length === 0 ? (
                        <p className="admin-aviso">
                          Cadastre uma empresa antes de criar um orçamento.
                        </p>
                      ) : produtos.length === 0 ? (
                        <p className="admin-aviso">
                          Cadastre produtos antes de criar um orçamento.
                        </p>
                      ) : (
                        <form className="admin-formulario" onSubmit={cadastrarOrcamento}>
                          <label className="admin-campo-completo">
                            Empresa *
                            <select
                              value={novoOrcamento.empresa_id}
                              onChange={e => atualizarOrcamento('empresa_id', e.target.value)}
                              required
                            >
                              <option value="">Selecione uma empresa</option>
                              {empresas.map(empresa => (
                                <option key={empresa.id} value={empresa.id}>
                                  {empresa.razao_social || empresa.nome_fantasia}
                                </option>
                              ))}
                            </select>
                          </label>

                          <div className="admin-campo-completo">
                            <div className="admin-secao-topo">
                              <div>
                                <h3>Produtos do orçamento</h3>
                                <p>Adicione um ou mais produtos</p>
                              </div>
                              <button type="button" className="admin-botao-secundario" onClick={adicionarItemOrcamento}>
                                + Adicionar produto
                              </button>
                            </div>

                            {novoOrcamento.itens.map((item, indice) => (
                              <div className="admin-item-orcamento" key={indice}>
                                <label>
                                  Produto *
                                  <select
                                    value={item.produto_id}
                                    onChange={e => atualizarItemOrcamento(indice, 'produto_id', e.target.value)}
                                    required
                                  >
                                    <option value="">Selecione um produto</option>
                                    {produtos.map(produto => (
                                      <option key={produto.id} value={produto.id}>
                                        {produto.nome} — {formatarPreco(produto.preco_venda)}
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label>
                                  Quantidade *
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={item.quantidade}
                                    onChange={e => atualizarItemOrcamento(indice, 'quantidade', e.target.value)}
                                    required
                                  />
                                </label>

                                {novoOrcamento.itens.length > 1 && (
                                  <button type="button" className="admin-botao-rejeitar" onClick={() => removerItemOrcamento(indice)}>
                                    Remover
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>

                          <label>
                            Desconto (R$)
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={novoOrcamento.desconto}
                              onChange={e => atualizarOrcamento('desconto', e.target.value)}
                            />
                          </label>

                          <label>
                            Validade do orçamento
                            <input
                              type="date"
                              value={novoOrcamento.validade}
                              onChange={e => atualizarOrcamento('validade', e.target.value)}
                            />
                          </label>

                          <label className="admin-campo-completo">
                            Observações
                            <textarea
                              value={novoOrcamento.observacoes}
                              onChange={e => atualizarOrcamento('observacoes', e.target.value)}
                              placeholder="Condições comerciais, prazo de entrega ou outras informações..."
                            />
                          </label>

                          <p className="admin-aviso admin-campo-completo">
                            Os preços serão consultados diretamente no cadastro dos produtos. O orçamento será criado com status Em análise.
                          </p>

                          <button className="admin-botao-principal admin-campo-completo" type="submit" disabled={salvandoOrcamento}>
                            {salvandoOrcamento ? 'Salvando orçamento...' : 'Cadastrar orçamento'}
                          </button>
                        </form>
                      )}
                    </>
                  ) : orcamentoSelecionado ? (
                    <>
                      <div className="admin-secao-topo">
                        <div>
                          <h2>Orçamento #{orcamentoSelecionado.id}</h2>
                          <p>Detalhes comerciais e produtos solicitados</p>
                        </div>
                        <button className="admin-atualizar" type="button" onClick={fecharDetalhesOrcamento}>
                          ← Voltar para orçamentos
                        </button>
                      </div>

                      {carregandoOrcamento ? (
                        <p className="admin-mensagem">Carregando orçamento...</p>
                      ) : (
                        <>
                          <div className="admin-detalhes-grid">
                            <div>
                              <h3>Empresa</h3>
                              <p><strong>Razão social:</strong> {orcamentoSelecionado.razao_social || '-'}</p>
                              <p><strong>Nome fantasia:</strong> {orcamentoSelecionado.nome_fantasia || '-'}</p>
                              <p><strong>CNPJ:</strong> {formatarCnpj(orcamentoSelecionado.cnpj)}</p>
                            </div>

                            <div>
                              <h3>Informações comerciais</h3>
                              <p><strong>Data:</strong> {formatarData(orcamentoSelecionado.created_at)}</p>
                              <p><strong>Validade:</strong> {orcamentoSelecionado.validade || 'Não informada'}</p>
                              <p><strong>Status:</strong> {orcamentoSelecionado.status}</p>
                            </div>

                            <div>
                              <h3>Valores</h3>
                              <p><strong>Subtotal:</strong> {formatarPreco(orcamentoSelecionado.subtotal)}</p>
                              <p><strong>Desconto:</strong> {formatarPreco(orcamentoSelecionado.desconto)}</p>
                              <p><strong>Total:</strong> {formatarPreco(orcamentoSelecionado.total)}</p>
                            </div>
                          </div>

                          <div className="admin-painel-interno">
                            <h3>Produtos do orçamento</h3>
                            <div className="admin-tabela-scroll">
                              <table className="admin-tabela">
                                <thead>
                                  <tr><th>Produto</th><th>Quantidade</th><th>Preço unitário</th><th>Subtotal</th></tr>
                                </thead>
                                <tbody>
                                  {(orcamentoSelecionado.itens || []).map(item => (
                                    <tr key={item.id}>
                                      <td><strong>{item.produto_nome}</strong></td>
                                      <td>{item.quantidade}</td>
                                      <td>{formatarPreco(item.preco_unitario)}</td>
                                      <td>{formatarPreco(item.subtotal)}</td>
                                    </tr>
                                  ))}
                                  {(!orcamentoSelecionado.itens || orcamentoSelecionado.itens.length === 0) && (
                                    <tr><td colSpan="4">Nenhum produto encontrado neste orçamento.</td></tr>
                                  )}
                                </tbody>
                              </table>
                            </div>

                            {orcamentoSelecionado.observacoes && (
                              <p><strong>Observações:</strong> {orcamentoSelecionado.observacoes}</p>
                            )}

                            <div className="admin-total-venda">
                              Total do orçamento:
                              <strong>{formatarPreco(orcamentoSelecionado.total)}</strong>
                            </div>
                          </div>

                          {orcamentoSelecionado.status === 'EM_ANALISE' && (
                            <div className="admin-acoes-orcamento">
                              <button type="button" className="admin-botao-principal" disabled={processandoOrcamento} onClick={() => atualizarStatusOrcamento('APROVADO')}>
                                {processandoOrcamento ? 'Processando...' : 'Aprovar orçamento'}
                              </button>
                              <button type="button" className="admin-botao-rejeitar" disabled={processandoOrcamento} onClick={() => atualizarStatusOrcamento('REJEITADO')}>
                                Rejeitar orçamento
                              </button>
                            </div>
                          )}

                          {orcamentoSelecionado.status === 'APROVADO' && (
                            <div className="admin-acoes-orcamento">
                              <button type="button" className="admin-botao-principal" disabled={processandoOrcamento} onClick={converterOrcamento}>
                                {processandoOrcamento ? 'Convertendo...' : 'Converter em venda'}
                              </button>
                            </div>
                          )}

                          {orcamentoSelecionado.status === 'CONVERTIDO' && (
                            <p className="admin-aviso">Este orçamento já foi convertido em venda.</p>
                          )}

                          {orcamentoSelecionado.status === 'REJEITADO' && (
                            <p className="admin-aviso">Este orçamento foi rejeitado.</p>
                          )}
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="admin-secao-topo">
                        <div>
                          <h2>Orçamentos empresariais</h2>
                          <p>{orcamentos.length} orçamentos encontrados</p>
                        </div>

                        <button type="button" className="admin-botao-principal" onClick={abrirNovoOrcamento}>
                          + Novo orçamento
                        </button>
                      </div>

                      {orcamentos.length === 0 ? (
                        <p className="admin-vazio">Nenhum orçamento cadastrado até o momento.</p>
                      ) : (
                        <div className="admin-tabela-scroll">
                          <table className="admin-tabela">
                            <thead>
                              <tr>
                                <th>Número</th>
                                <th>Empresa</th>
                                <th>Data</th>
                                <th>Subtotal</th>
                                <th>Desconto</th>
                                <th>Total</th>
                                <th>Status</th>
                                <th>Ação</th>
                              </tr>
                            </thead>
                            <tbody>
                              {orcamentos.map(orcamento => (
                                <tr key={orcamento.id}>
                                  <td><strong>#{orcamento.id}</strong></td>
                                  <td>{orcamento.razao_social || orcamento.nome_fantasia || `Empresa #${orcamento.empresa_id}`}</td>
                                  <td>{formatarData(orcamento.created_at)}</td>
                                  <td>{formatarPreco(orcamento.subtotal)}</td>
                                  <td>{formatarPreco(orcamento.desconto)}</td>
                                  <td><strong>{formatarPreco(orcamento.total)}</strong></td>
                                  <td>
                                    <span className={`admin-status-orcamento ${String(orcamento.status || '').toLowerCase()}`}>
                                      {orcamento.status === 'EM_ANALISE'
                                        ? 'Em análise'
                                        : orcamento.status === 'APROVADO'
                                          ? 'Aprovado'
                                          : orcamento.status === 'REJEITADO'
                                            ? 'Rejeitado'
                                            : orcamento.status === 'CONVERTIDO'
                                              ? 'Convertido'
                                              : orcamento.status}
                                    </span>
                                  </td>
                                  <td>
                                    <button type="button" className="admin-botao-detalhes" onClick={() => abrirDetalhesOrcamento(orcamento.id)}>
                                      Ver detalhes
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>
    </div>
  )
}

function CardIndicador({ titulo, valor, descricao, icone, cor }) {
  return (
    <article className="admin-card">
      <div className="admin-card-topo">
        <span>{titulo}</span>
        <span className={`admin-icone ${cor}`}>{icone}</span>
      </div>
      <strong>{valor}</strong>
      <small>{descricao}</small>
    </article>
  )
}

function TabelaVendas({
  vendas,
  formatarPreco,
  formatarData,
  nomeStatus,
  classeStatus,
  abrirDetalhesVenda
}) {
  if (vendas.length === 0) {
    return <p className="admin-vazio">Nenhum pedido registrado até o momento.</p>
  }

  return (
    <div className="admin-tabela-scroll">
      <table className="admin-tabela">
        <thead>
          <tr><th>Pedido</th><th>Cliente</th><th>Data</th><th>Total</th><th>Status</th><th>Ação</th></tr>
        </thead>
        <tbody>
          {vendas.map(venda => (
            <tr key={venda.id}>
              <td><strong>#{venda.id}</strong></td>
              <td>{venda.cliente || '-'}</td>
              <td>{formatarData(venda.created_at)}</td>
              <td>{formatarPreco(venda.total)}</td>
              <td>
                <span className={`admin-status-venda ${classeStatus(venda.status)}`}>
                  {nomeStatus(venda.status)}
                </span>
              </td>
              <td>
                <button type="button" className="admin-botao-detalhes" onClick={() => abrirDetalhesVenda(venda.id)}>
                  Ver detalhes
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TabelaEstoque({ estoque }) {
  if (estoque.length === 0) {
    return <p className="admin-vazio">Nenhum produto encontrado no estoque.</p>
  }

  return (
    <div className="admin-tabela-scroll">
      <table className="admin-tabela">
        <thead>
          <tr><th>Produto</th><th>SKU</th><th>Categoria</th><th>Estoque atual</th><th>Estoque mínimo</th><th>Situação</th></tr>
        </thead>
        <tbody>
          {estoque.map(produto => {
            const baixo = Number(produto.estoque_atual) <= Number(produto.estoque_minimo)

            return (
              <tr key={produto.id}>
                <td><strong>{produto.nome}</strong></td>
                <td>{produto.sku}</td>
                <td>{produto.categoria}</td>
                <td>{produto.estoque_atual}</td>
                <td>{produto.estoque_minimo}</td>
                <td>
                  <span className={`admin-status ${baixo ? 'baixo' : 'normal'}`}>
                    {baixo ? 'Estoque baixo' : 'Normal'}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function TabelaMovimentacoes({ movimentacoes, formatarData }) {
  if (movimentacoes.length === 0) {
    return <p className="admin-vazio">Nenhuma movimentação registrada.</p>
  }

  return (
    <div className="admin-tabela-scroll">
      <table className="admin-tabela">
        <thead>
          <tr><th>Produto</th><th>Operação</th><th>Quantidade</th><th>Saldo anterior</th><th>Saldo posterior</th><th>Observação</th><th>Data</th></tr>
        </thead>
        <tbody>
          {movimentacoes.map(item => (
            <tr key={item.id}>
              <td><strong>{item.produto}</strong></td>
              <td>{item.tipo}</td>
              <td>{item.quantidade}</td>
              <td>{item.saldo_anterior}</td>
              <td>{item.saldo_posterior}</td>
              <td>{item.observacao || '-'}</td>
              <td>{formatarData(item.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default Admin

