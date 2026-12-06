
import { useCallback, useEffect, useState } from 'react'
import './App.css'
import Admin from './Admin'
import Login from './Login'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'

const dadosClienteIniciais = {
  cliente: '',
  email: '',
  telefone: '',
  cpf: '',
  cep: '',
  endereco: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  estado: ''
}

function obterImagem(categoria) {
  const imagens = {
    Computadores: '💻',
    Smartphones: '📱',
    Áudio: '🎧',
    Periféricos: '🖱️',
    Games: '🎮',
    Acessórios: '🔌'
  }

  return imagens[categoria] || '📦'
}

function App() {
  const [produtos, setProdutos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroProdutos, setErroProdutos] = useState('')

  const [carrinho, setCarrinho] = useState([])
  const [carrinhoAberto, setCarrinhoAberto] = useState(false)
  const [checkoutAberto, setCheckoutAberto] = useState(false)

  const [pesquisa, setPesquisa] = useState('')
  const [categoriaSelecionada, setCategoriaSelecionada] = useState('Todas')
  const [painelAdmin, setPainelAdmin] = useState(false)

  const [token, setToken] = useState(
    () => sessionStorage.getItem('techstore_admin_token') || ''
  )

  const [dadosCliente, setDadosCliente] = useState(dadosClienteIniciais)
  const [finalizando, setFinalizando] = useState(false)
  const [erroCheckout, setErroCheckout] = useState('')
  const [pedidoConfirmado, setPedidoConfirmado] = useState(null)

  // Buscar produtos da API
  const carregarProdutos = useCallback(async () => {
    try {
      setCarregando(true)
      setErroProdutos('')

      const resposta = await fetch(`${API}/api/produtos`)

      if (!resposta.ok) {
        throw new Error('Não foi possível carregar os produtos.')
      }

      const dados = await resposta.json()

      const produtosFormatados = dados.map((produto) => ({
        ...produto,
        preco: Number(produto.preco_venda) || 0,
        estoque: Number(produto.estoque_atual) || 0,
        categoria: produto.categoria || 'Outros',
        descricao: produto.descricao || 'Produto de tecnologia',
        imagem: obterImagem(produto.categoria)
      }))

      setProdutos(produtosFormatados)
    } catch (erro) {
      setErroProdutos(
        'Não foi possível conectar à loja. Verifique se o backend está funcionando.'
      )
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    carregarProdutos()
  }, [carregarProdutos])

  function entrarAdmin(novoToken) {
    sessionStorage.setItem('techstore_admin_token', novoToken)
    setToken(novoToken)
  }

  function sairAdmin() {
    sessionStorage.removeItem('techstore_admin_token')
    setToken('')
    setPainelAdmin(false)
  }

  function adicionarAoCarrinho(produto) {
    if (produto.estoque <= 0) return

    setPedidoConfirmado(null)

    setCarrinho((atual) => {
      const existe = atual.find((item) => item.id === produto.id)

      if (existe) {
        if (existe.quantidade >= produto.estoque) return atual

        return atual.map((item) =>
          item.id === produto.id
            ? { ...item, quantidade: item.quantidade + 1 }
            : item
        )
      }

      return [...atual, { ...produto, quantidade: 1 }]
    })
  }

  function alterarQuantidade(id, variacao) {
    setCarrinho((atual) =>
      atual
        .map((item) => {
          if (item.id !== id) return item

          const novaQuantidade = item.quantidade + variacao

          if (novaQuantidade > item.estoque) return item

          return { ...item, quantidade: novaQuantidade }
        })
        .filter((item) => item.quantidade > 0)
    )
  }

  function removerProduto(id) {
    setCarrinho((atual) => atual.filter((item) => item.id !== id))
  }

  function atualizarDadosCliente(evento) {
    const { name, value } = evento.target

    setDadosCliente((atual) => ({
      ...atual,
      [name]: value
    }))
  }

  function abrirCheckout() {
    if (carrinho.length === 0) return

    setErroCheckout('')
    setCheckoutAberto(true)
    setCarrinhoAberto(true)
  }

  function voltarAoCarrinho() {
    setCheckoutAberto(false)
    setErroCheckout('')
  }

  async function finalizarCompra(evento) {
    evento.preventDefault()

    if (carrinho.length === 0) {
      setErroCheckout('Seu carrinho está vazio.')
      return
    }

    try {
      setFinalizando(true)
      setErroCheckout('')

      const pedido = {
        ...dadosCliente,
        itens: carrinho.map((item) => ({
          produto_id: item.id,
          quantidade: item.quantidade
        }))
      }

      const resposta = await fetch(`${API}/api/vendas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(pedido)
      })

      const resultado = await resposta.json()

      if (!resposta.ok) {
        throw new Error(
          resultado.erro ||
          resultado.mensagem ||
          'Não foi possível finalizar a compra. Verifique os dados e o estoque.'
        )
      }

      const numeroPedido =
        resultado.vendaId ??
        resultado.id ??
        resultado.venda?.id ??
        resultado.pedido?.id ??
        null

      setPedidoConfirmado({
        id: numeroPedido,
        total: Number(resultado.total) || valorTotal
      })

      setCarrinho([])
      setDadosCliente(dadosClienteIniciais)
      setCheckoutAberto(false)
      setErroCheckout('')
      setCarrinhoAberto(true)

      await carregarProdutos()
    } catch (erro) {
      setErroCheckout(erro.message)
    } finally {
      setFinalizando(false)
    }
  }

  const quantidadeTotal = carrinho.reduce(
    (total, item) => total + item.quantidade,
    0
  )

  const valorTotal = carrinho.reduce(
    (total, item) => total + item.preco * item.quantidade,
    0
  )

  const categorias = [
    'Todas',
    ...new Set(produtos.map((produto) => produto.categoria))
  ]

  const produtosFiltrados = produtos.filter((produto) => {
    const termo = pesquisa.toLowerCase().trim()

    const correspondePesquisa =
      produto.nome.toLowerCase().includes(termo) ||
      produto.categoria.toLowerCase().includes(termo) ||
      produto.descricao.toLowerCase().includes(termo)

    const correspondeCategoria =
      categoriaSelecionada === 'Todas' ||
      produto.categoria === categoriaSelecionada

    return correspondePesquisa && correspondeCategoria
  })

  const formatarPreco = (valor) =>
    Number(valor).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    })

  // Painel administrativo
  if (painelAdmin) {
    if (token) {
      return <Admin token={token} onVoltar={sairAdmin} />
    }

    return (
      <Login
        onLogin={entrarAdmin}
        onVoltar={() => setPainelAdmin(false)}
      />
    )
  }

  return (
    <div className="app">

      {/* CABEÇALHO */}
      <header className="topo">
        <div className="container topo-conteudo">

          <a className="logo" href="#">
            TECH<span>STORE</span>
            <small>TECNOLOGIA AO SEU ALCANCE</small>
          </a>

          <div className="pesquisa">
            <input
              type="text"
              placeholder="O que você está procurando?"
              value={pesquisa}
              onChange={(e) => setPesquisa(e.target.value)}
            />
            <button aria-label="Pesquisar">⌕</button>
          </div>

          <div className="acoes">
            <button
              className="conta"
              onClick={() => setPainelAdmin(true)}
            >
              ⚙ Painel administrativo
            </button>

            <button
              className="carrinho"
              onClick={() => {
                setCarrinhoAberto(!carrinhoAberto)
                setCheckoutAberto(false)
              }}
            >
              🛒 Carrinho <span>{quantidadeTotal}</span>
            </button>
          </div>

        </div>
      </header>

      {/* CONFIRMAÇÃO DO PEDIDO */}
      {pedidoConfirmado && (
        <section className="container confirmacao-pedido">
          <div className="confirmacao-icone">✓</div>

          <div>
            <h2>Compra realizada com sucesso!</h2>

            <p>
              Seu pedido
              {pedidoConfirmado.id
                ? ` #${pedidoConfirmado.id}`
                : ''} foi registrado.
            </p>

            <strong>
              Total: {formatarPreco(pedidoConfirmado.total)}
            </strong>

            <p className="confirmacao-aviso">
              Esta compra foi registrada no sistema. O pagamento ainda não
              está integrado a uma operadora financeira.
            </p>
          </div>

          <button
            onClick={() => {
              setPedidoConfirmado(null)
              setCarrinhoAberto(false)
            }}
          >
            Continuar comprando
          </button>
        </section>
      )}

      {/* CARRINHO E CHECKOUT */}
      {carrinhoAberto && (
        <section className="container painel-carrinho">

          <div className="carrinho-titulo">
            <h2>
              {checkoutAberto ? 'Finalizar compra' : 'Meu carrinho'}
            </h2>

            <button
              onClick={() => {
                setCarrinhoAberto(false)
                setCheckoutAberto(false)
              }}
              aria-label="Fechar carrinho"
            >
              ✕
            </button>
          </div>

          {carrinho.length === 0 ? (
            !pedidoConfirmado && <p>Seu carrinho está vazio.</p>
          ) : (
            <>
              {!checkoutAberto ? (
                <>
                  {carrinho.map((item) => (
                    <div className="item-carrinho" key={item.id}>

                      <span className="item-emoji">
                        {item.imagem_url ? (
                          <img
                            src={item.imagem_url}
                            alt={item.nome}
                            style={{
                              width: '55px',
                              height: '55px',
                              objectFit: 'contain'
                            }}
                          />
                        ) : (
                          item.imagem
                        )}
                      </span>

                      <div className="item-detalhes">
                        <strong>{item.nome}</strong>
                        <small>{formatarPreco(item.preco)}</small>

                        <div className="quantidade-controle">
                          <button
                            onClick={() => alterarQuantidade(item.id, -1)}
                          >
                            −
                          </button>

                          <span>{item.quantidade}</span>

                          <button
                            onClick={() => alterarQuantidade(item.id, 1)}
                            disabled={item.quantidade >= item.estoque}
                            title={
                              item.quantidade >= item.estoque
                                ? 'Limite de estoque atingido'
                                : 'Adicionar uma unidade'
                            }
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <button
                        className="remover-item"
                        onClick={() => removerProduto(item.id)}
                      >
                        Remover
                      </button>

                    </div>
                  ))}

                  <div className="carrinho-total">
                    <strong>
                      Total: {formatarPreco(valorTotal)}
                    </strong>
                  </div>

                  <button
                    className="botao-finalizar"
                    onClick={abrirCheckout}
                  >
                    Continuar para entrega
                  </button>
                </>
              ) : (
                <div className="checkout-layout">

                  <form
                    className="checkout-formulario"
                    onSubmit={finalizarCompra}
                  >
                    <div className="checkout-secao">
                      <h3>1. Dados pessoais</h3>

                      <div className="checkout-campos">
                        <label className="campo-checkout campo-largo">
                          Nome completo *
                          <input
                            name="cliente"
                            value={dadosCliente.cliente}
                            onChange={atualizarDadosCliente}
                            placeholder="Digite seu nome completo"
                            required
                          />
                        </label>

                        <label className="campo-checkout">
                          E-mail *
                          <input
                            type="email"
                            name="email"
                            value={dadosCliente.email}
                            onChange={atualizarDadosCliente}
                            placeholder="seuemail@email.com"
                            required
                          />
                        </label>

                        <label className="campo-checkout">
                          Telefone
                          <input
                            type="tel"
                            name="telefone"
                            value={dadosCliente.telefone}
                            onChange={atualizarDadosCliente}
                            placeholder="(51) 99999-9999"
                          />
                        </label>

                        <label className="campo-checkout">
                          CPF
                          <input
                            name="cpf"
                            value={dadosCliente.cpf}
                            onChange={atualizarDadosCliente}
                            placeholder="000.000.000-00"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="checkout-secao">
                      <h3>2. Endereço de entrega</h3>

                      <div className="checkout-campos">
                        <label className="campo-checkout">
                          CEP *
                          <input
                            name="cep"
                            value={dadosCliente.cep}
                            onChange={atualizarDadosCliente}
                            placeholder="00000-000"
                            required
                          />
                        </label>

                        <label className="campo-checkout campo-largo">
                          Endereço *
                          <input
                            name="endereco"
                            value={dadosCliente.endereco}
                            onChange={atualizarDadosCliente}
                            placeholder="Rua, avenida..."
                            required
                          />
                        </label>

                        <label className="campo-checkout">
                          Número *
                          <input
                            name="numero"
                            value={dadosCliente.numero}
                            onChange={atualizarDadosCliente}
                            placeholder="Número"
                            required
                          />
                        </label>

                        <label className="campo-checkout">
                          Complemento
                          <input
                            name="complemento"
                            value={dadosCliente.complemento}
                            onChange={atualizarDadosCliente}
                            placeholder="Apartamento, bloco..."
                          />
                        </label>

                        <label className="campo-checkout">
                          Bairro *
                          <input
                            name="bairro"
                            value={dadosCliente.bairro}
                            onChange={atualizarDadosCliente}
                            placeholder="Bairro"
                            required
                          />
                        </label>

                        <label className="campo-checkout">
                          Cidade *
                          <input
                            name="cidade"
                            value={dadosCliente.cidade}
                            onChange={atualizarDadosCliente}
                            placeholder="Cidade"
                            required
                          />
                        </label>

                        <label className="campo-checkout">
                          Estado *
                          <input
                            name="estado"
                            value={dadosCliente.estado}
                            onChange={atualizarDadosCliente}
                            placeholder="UF"
                            maxLength={2}
                            required
                          />
                        </label>
                      </div>
                    </div>

                    {erroCheckout && (
                      <p className="erro-checkout">
                        {erroCheckout}
                      </p>
                    )}

                    <div className="checkout-acoes">
                      <button
                        type="button"
                        className="botao-voltar"
                        onClick={voltarAoCarrinho}
                        disabled={finalizando}
                      >
                        Voltar ao carrinho
                      </button>

                      <button
                        type="submit"
                        className="botao-finalizar"
                        disabled={finalizando}
                      >
                        {finalizando
                          ? 'Processando pedido...'
                          : 'Confirmar compra'}
                      </button>
                    </div>
                  </form>

                  <aside className="resumo-pedido">
                    <h3>Resumo do pedido</h3>

                    {carrinho.map((item) => (
                      <div className="resumo-item" key={item.id}>
                        <span>
                          {item.nome} × {item.quantidade}
                        </span>

                        <strong>
                          {formatarPreco(item.preco * item.quantidade)}
                        </strong>
                      </div>
                    ))}

                    <div className="resumo-total">
                      <span>Total</span>
                      <strong>{formatarPreco(valorTotal)}</strong>
                    </div>

                    <p>
                      O estoque será atualizado após a confirmação do pedido.
                    </p>
                  </aside>

                </div>
              )}
            </>
          )}

        </section>
      )}

      {/* MENU */}
      <nav className="menu">
        <div className="container menu-conteudo">
          <a href="#">Início</a>
          <a href="#produtos">Computadores</a>
          <a href="#produtos">Smartphones</a>
          <a href="#produtos">Áudio</a>
          <a href="#produtos">Periféricos</a>
          <a href="#produtos">Acessórios</a>
          <a href="#produtos">Games</a>
        </div>
      </nav>

      <main>

        {/* BANNER */}
        <section className="container banner">
          <div className="banner-texto">
            <span className="etiqueta">
              TECNOLOGIA E INOVAÇÃO
            </span>

            <h1>
              O futuro da tecnologia está aqui.
            </h1>

            <p>
              Encontre os melhores produtos para transformar seu dia a dia.
            </p>

            <a href="#produtos" className="botao-principal">
              Explorar produtos →
            </a>
          </div>

          <div className="banner-visual" aria-hidden="true">
            <div className="circulo">⌁</div>
            <span>💻</span>
            <span>🎧</span>
            <span>📱</span>
          </div>
        </section>

        {/* BENEFÍCIOS */}
        <section className="container beneficios">
          <div>
            🚚
            <span>
              <strong>Entrega segura</strong>
              <small>Receba em sua casa</small>
            </span>
          </div>

          <div>
            🔒
            <span>
              <strong>Compra protegida</strong>
              <small>Seus dados seguros</small>
            </span>
          </div>

          <div>
            💳
            <span>
              <strong>Pagamento facilitado</strong>
              <small>Praticidade para comprar</small>
            </span>
          </div>

          <div>
            ⭐
            <span>
              <strong>Qualidade garantida</strong>
              <small>Produtos selecionados</small>
            </span>
          </div>
        </section>

        {/* PRODUTOS */}
        <section className="container produtos" id="produtos">
          <div className="secao-cabecalho">
            <div>
              <span className="etiqueta">
                NOSSA SELEÇÃO
              </span>

              <h2>Produtos em destaque</h2>

              <p>
                Encontre tecnologia para todos os momentos.
              </p>
            </div>

            <a href="#produtos">
              Ver todos →
            </a>
          </div>

          {/* FILTROS */}
          <div className="filtros-categorias">
            {categorias.map((categoria) => (
              <button
                key={categoria}
                className={
                  categoriaSelecionada === categoria
                    ? 'filtro ativo'
                    : 'filtro'
                }
                onClick={() => setCategoriaSelecionada(categoria)}
              >
                {categoria}
              </button>
            ))}
          </div>

          {/* LISTAGEM */}
          <div className="produtos-grid">
            {carregando && (
              <p className="sem-produtos">
                Carregando produtos...
              </p>
            )}

            {!carregando && erroProdutos && (
              <p className="sem-produtos">
                {erroProdutos}
              </p>
            )}

            {!carregando &&
              !erroProdutos &&
              produtosFiltrados.map((produto) => (
                <article className="produto-card" key={produto.id}>
                  <div className="produto-imagem">
                    {produto.imagem_url ? (
                      <img
                        src={produto.imagem_url}
                        alt={produto.nome}
                        style={{
                          maxWidth: '100%',
                          maxHeight: '100%',
                          objectFit: 'contain'
                        }}
                      />
                    ) : (
                      produto.imagem
                    )}
                  </div>

                  <div className="produto-info">
                    <span className="produto-categoria">
                      {produto.categoria}
                    </span>

                    <h3>{produto.nome}</h3>
                    <p>{produto.descricao}</p>

                    <strong className="preco">
                      {formatarPreco(produto.preco)}
                    </strong>

                    <p>
                      {produto.estoque > 0
                        ? `Estoque disponível: ${produto.estoque}`
                        : 'Produto indisponível'}
                    </p>

                    <button
                      className="botao-comprar"
                      onClick={() => adicionarAoCarrinho(produto)}
                      disabled={produto.estoque <= 0}
                    >
                      {produto.estoque > 0
                        ? 'Adicionar ao carrinho'
                        : 'Sem estoque'}
                    </button>
                  </div>
                </article>
              ))}

            {!carregando &&
              !erroProdutos &&
              produtosFiltrados.length === 0 && (
                <p className="sem-produtos">
                  Nenhum produto encontrado.
                  Tente outra pesquisa ou categoria.
                </p>
              )}
          </div>
        </section>
      </main>

      {/* RODAPÉ */}
      <footer>
        <div className="container rodape">
          <a className="logo" href="#">
            TECH<span>STORE</span>
          </a>

          <p>
            © 2026 TECH STORE. Tecnologia ao seu alcance.
          </p>
        </div>
      </footer>
    </div>
  )
}

export default App
