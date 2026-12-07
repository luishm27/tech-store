# Deploy na AWS (Learner Lab) — Tech Store

Guia para publicar a **Tech Store** no **AWS Academy Learner Lab** com **alta disponibilidade (Multi-AZ) na camada web**, **Application Load Balancer** e **monitoramento no CloudWatch**. Todo o ambiente é criado por um único template do CloudFormation (`aws/template.yaml`), executado no **CloudShell**.

> Repositório: <https://github.com/luishm27/tech-store>

---

## Sumário

1. [Requisitos da atividade x o que foi implementado](#1-requisitos-da-atividade-x-o-que-foi-implementado)
2. [Arquitetura](#2-arquitetura)
3. [Pré-requisitos](#3-pré-requisitos)
4. [Passo a passo (CloudShell)](#4-passo-a-passo-cloudshell)
5. [Testes e evidências para o trabalho](#5-testes-e-evidências-para-o-trabalho)
6. [Monitoramento (CloudWatch)](#6-monitoramento-cloudwatch)
7. [Parâmetros do template](#7-parâmetros-do-template)
8. [Custos, sessão do laboratório e como apagar tudo](#8-custos-sessão-do-laboratório-e-como-apagar-tudo)
9. [Limitações conhecidas (para explicar na apresentação)](#9-limitações-conhecidas-para-explicar-na-apresentação)
10. [Solução de problemas](#10-solução-de-problemas)

---

## 1. Requisitos da atividade x o que foi implementado

| Requisito | Como foi atendido |
|---|---|
| Implementar a aplicação em uma conta AWS usando EC2, ECS/EKS e/ou Lambda | **EC2**: instâncias web (Auto Scaling) e instância da API. |
| **Alta disponibilidade (Multi-AZ) na camada WEB**, com load balancer | **Auto Scaling Group** com no mínimo 2 instâncias em **2 zonas de disponibilidade**, atrás de um **Application Load Balancer** com verificação de saúde. Se uma instância ou zona falha, o balanceador deixa de enviar tráfego a ela e o Auto Scaling cria outra. |
| Ao menos uma ferramenta de monitoramento com **dashboards funcionais** | **CloudWatch**: dashboard com 7 gráficos (requisições, respostas 2xx/4xx/5xx, saúde das instâncias, tempo de resposta, CPU, Auto Scaling) e 4 alarmes. |

---

## 2. Arquitetura

```
                     Internet
                         │  HTTP :80
                         ▼
            ┌─────────────────────────┐
            │ Application Load Balancer│   (subnets nas 2 zonas)
            └────────┬────────┬────────┘
                     │        │          verificação de saúde: /healthz
        ┌────────────▼──┐  ┌──▼────────────┐
        │ Zona A        │  │ Zona B        │      Auto Scaling Group (mín. 2, máx. 4)
        │ EC2 web       │  │ EC2 web       │      Nginx: serve o frontend (React)
        │ Nginx         │  │ Nginx         │      e repassa /api para a API
        └──────┬────────┘  └────────┬──────┘
               │      /api :3001    │
               └─────────┬──────────┘
                         ▼
                ┌──────────────────┐
                │ EC2 da API       │      Node.js + Express
                │ (Zona A)         │      Banco SQLite (arquivo no disco EBS)
                └──────────────────┘

   CloudWatch: dashboard + alarmes (ALB, Auto Scaling, EC2)
```

**Fluxo:** o usuário acessa o endereço do Load Balancer → o balanceador escolhe uma instância web saudável → o Nginx entrega o site (React) e, nas chamadas `/api/...`, repassa para a API → a API lê e grava no banco.

**Segurança (Security Groups):** a internet só chega ao Load Balancer (porta 80); as instâncias web só aceitam tráfego **do** Load Balancer; a API só aceita tráfego **das** instâncias web (porta 3001). Não há porta SSH aberta; para entrar em uma instância use o **Session Manager** (EC2 → Connect).

**Rede:** VPC própria `10.0.0.0/16` com 2 subnets públicas (uma por zona) e sem NAT Gateway, para não consumir o crédito do laboratório.

### Recursos criados pelo template

| Recurso | Função |
|---|---|
| VPC, 2 subnets, Internet Gateway, rotas | Rede em 2 zonas de disponibilidade |
| 3 Security Groups | Isolamento entre Load Balancer, web e API |
| Application Load Balancer + Target Group + Listener | Balanceamento e health check (`/healthz`) |
| Launch Template + Auto Scaling Group | Camada web Multi-AZ (mín. 2, máx. 4), com política de escalonamento por CPU (alvo 50%) |
| 1 instância EC2 (API) | Node.js + Express + SQLite, como serviço `systemd` (reinicia sozinho) |
| Dashboard + 4 alarmes do CloudWatch | Monitoramento |

---

## 3. Pré-requisitos

- Learner Lab **iniciado** (**Start Lab** e bolinha verde ao lado de **AWS**).
- Região **N. Virginia (us-east-1)** (o laboratório só permite `us-east-1` e `us-west-2`).
- O código mais recente enviado ao GitHub (o template é baixado de lá):
  ```bash
  git add .
  git commit -m "Adiciona deploy AWS"
  git push
  ```

---

## 4. Passo a passo (CloudShell)

1. No AWS Academy, abra o **Learner Lab**, clique em **Start Lab** e, quando a bolinha ficar verde, em **AWS** para abrir o console.
2. Confira no canto superior direito se a região é **N. Virginia (us-east-1)**.
3. Abra o **CloudShell** (ícone `>_` na barra superior) e espere o terminal iniciar.
4. Baixe o projeto e entre na pasta do template:
   ```bash
   git clone https://github.com/luishm27/tech-store.git
   cd tech-store/aws
   ```
5. Crie o ambiente (troque `SUA-SENHA-AQUI`; use 8 a 40 caracteres entre letras, números, `_`, `.` e `-`):
   ```bash
   aws cloudformation deploy \
     --template-file template.yaml \
     --stack-name tech-store \
     --parameter-overrides AdminUser=admin AdminPassword='SUA-SENHA-AQUI' \
     --region us-east-1
   ```
   O comando fica em andamento por cerca de **5 a 8 minutos** e termina com `Successfully created/updated stack`.
6. Veja os endereços criados:
   ```bash
   aws cloudformation describe-stacks --stack-name tech-store --region us-east-1 \
     --query "Stacks[0].Outputs[].[OutputKey,OutputValue]" --output table
   ```
   Anote o **SiteUrl** e o **DashboardUrl**.
7. **Aguarde mais 5 a 10 minutos.** O comando acima termina quando as instâncias são criadas, mas elas ainda estão instalando o Node.js e gerando o site. Acompanhe em **EC2 → Target Groups** (abra o grupo criado pela stack, cujo nome começa com `tech-`) → aba **Targets**: quando as 2 instâncias aparecerem como **healthy**, em zonas diferentes, o site está pronto.
8. Abra o **SiteUrl** no navegador. A loja deve listar 4 produtos de demonstração, e o painel administrativo aceita o usuário e a senha que você definiu.

---

## 5. Testes e evidências para o trabalho

Substitua `ENDERECO` pelo **SiteUrl** (sem a barra final).

| Teste | Como | Resultado esperado |
|---|---|---|
| Site no ar | Abrir `http://ENDERECO` | Loja com os produtos |
| API e banco | `http://ENDERECO/api/status` | `"servidor":"online","banco":"conectado"` |
| **Balanceamento entre zonas** | Abrir `http://ENDERECO/instancia` e atualizar várias vezes | Alterna entre duas instâncias, em **duas zonas** diferentes (ex.: `us-east-1a` e `us-east-1b`) |
| Painel admin | Entrar com o usuário e a senha do deploy | Abas carregam normalmente |
| **Alta disponibilidade** | Em **EC2 → Instances**, selecione **uma** instância `tech-store-web` → **Instance state → Terminate** | O site continua no ar pela outra instância; o dashboard mostra 1 instância "não saudável" e o Auto Scaling cria uma substituta (leva de 5 a 10 minutos para ficar saudável) |

**Gerar tráfego para encher os gráficos** (no CloudShell):

```bash
for i in $(seq 1 300); do curl -s -o /dev/null http://ENDERECO/api/produtos; sleep 0.5; done
```

**Sugestão de prints para o relatório:** console do EC2 com as instâncias em zonas diferentes; Target Group com os alvos `healthy`; resultado do `/instancia` alternando; dashboard do CloudWatch com tráfego; teste de falha (instância terminada e site no ar); stack `CREATE_COMPLETE` no CloudFormation.

---

## 6. Monitoramento (CloudWatch)

Abra o **DashboardUrl** (ou **CloudWatch → Dashboards → TechStore-tech-store**).

| Gráfico | O que mostra |
|---|---|
| Requisições no Load Balancer | Volume de acessos por minuto |
| Respostas HTTP (2xx / 4xx / 5xx) | Sucesso e erros |
| Instâncias web saudáveis x não saudáveis | Estado do health check por zona |
| Tempo de resposta | Latência média |
| CPU da camada web e da API | Uso de processamento |
| Instâncias web em serviço | Capacidade do Auto Scaling (desejada x em serviço) |
| Estado dos alarmes | Resumo dos 4 alarmes |

**Alarmes** (em **CloudWatch → Alarms**): instância web não saudável, erros 5xx acima de 5 por minuto, CPU da camada web acima de 70%, falha de verificação de status da instância da API.

> As métricas levam de 1 a 5 minutos para aparecer, e os gráficos só ficam interessantes depois de gerar tráfego.

---

## 7. Parâmetros do template

| Parâmetro | Padrão | Descrição |
|---|---|---|
| `RepoUrl` | `https://github.com/luishm27/tech-store.git` | Repositório público a ser publicado |
| `RepoBranch` | `main` | Branch publicada |
| `AdminUser` | `admin` | Usuário do painel administrativo |
| `AdminPassword` | *(obrigatório)* | Senha do painel (8 a 40 caracteres: letras, números, `_ . -`) |
| `WebInstanceType` | `t3.small` | Tipo das instâncias web (`t3.small` ou `t3.medium`) |
| `ApiInstanceType` | `t3.micro` | Tipo da instância da API |
| `WebMinSize` / `WebMaxSize` | `2` / `4` | Limites do Auto Scaling |
| `InstanceProfileName` | `LabInstanceProfile` | Perfil já existente no Learner Lab |
| `LatestAmiId` | AMI Amazon Linux 2023 mais recente | Resolvida automaticamente |

Para mudar um parâmetro, acrescente-o em `--parameter-overrides`, por exemplo: `WebInstanceType=t3.medium`.

**Para atualizar o site depois de mudar o código:** envie o código ao GitHub e recrie as instâncias web: **EC2 → Auto Scaling Groups → (grupo web) → Instance refresh → Start instance refresh**. Cada instância nova baixa a versão mais recente do repositório.

---

## 8. Custos, sessão do laboratório e como apagar tudo

- O **Load Balancer** e as instâncias **consomem o crédito** do laboratório enquanto existirem. Acompanhe o saldo na página do Learner Lab.
- Quando a **sessão do laboratório termina**, as instâncias EC2 podem ser paradas. Ao iniciar o lab de novo, espere alguns minutos e confira:
  - **Instância da API:** se estiver parada, inicie-a em **EC2 → Instances → Instance state → Start**. O banco está no disco dela e é mantido.
  - **Instâncias web:** o Auto Scaling cria novas automaticamente (demoram de 5 a 10 minutos para ficar saudáveis).
  - O endereço do Load Balancer **não muda**.
- **Para apagar tudo** ao terminar a avaliação (no CloudShell):
  ```bash
  aws cloudformation delete-stack --stack-name tech-store --region us-east-1
  ```
  Isso remove rede, Load Balancer, instâncias, dashboard e alarmes, e **apaga o banco de dados**.

---

## 9. Limitações conhecidas (para explicar na apresentação)

- **A alta disponibilidade vale para a camada web**, que é o que a atividade exige: 2 ou mais instâncias em zonas diferentes atrás do Load Balancer.
- **A API roda em uma única instância**, porque o banco é um arquivo SQLite (`sql.js`) que cada processo carrega na memória e regrava inteiro. Duas APIs com bancos separados mostrariam dados diferentes para cada usuário. Como evolução, o banco poderia migrar para o **Amazon RDS** (exigiria reescrever o acesso a dados) e a API também passaria a rodar em várias instâncias.
- **O banco fica no disco da instância da API:** os dados persistem em reinícios, mas são apagados ao deletar a stack.
- **O acesso é por HTTP** (porta 80), sem certificado, o que é suficiente para o laboratório.

---

## 10. Solução de problemas

| Sintoma | Causa provável | Solução |
|---|---|---|
| `AdminPassword` rejeitada pelo template | Caracteres não permitidos | Use só letras, números, `_`, `.` e `-` (8 a 40 caracteres) |
| Stack em `ROLLBACK` | Erro na criação de algum recurso | **CloudFormation → Stacks → tech-store → Events**: o primeiro evento em vermelho mostra o motivo. Apague a stack (`delete-stack`) e rode o deploy de novo |
| Erro sobre `LabInstanceProfile` | O nome do perfil é diferente na sua conta | Confira o nome em **EC2 → Launch instance → Advanced → IAM instance profile** e passe `InstanceProfileName=NOME` |
| Erro sobre tipo de instância indisponível na zona | Capacidade da zona | Apague a stack e rode de novo com `WebInstanceType=t3.medium` |
| Site abre "502 Bad Gateway" | Alvos ainda não saudáveis | Aguarde até 10 minutos e confira o Target Group |
| Alvos ficam `unhealthy` por mais de 15 minutos | Falha na instalação da instância | Conecte-se pelo **Session Manager** e veja `sudo tail -100 /var/log/techstore-user-data.log` |
| Loja abre, mas sem produtos ou com erro de conexão | API fora do ar | Em **EC2**, confira se a instância `tech-store-api` está rodando; na instância, `sudo journalctl -u techstore-api -n 50` |
| Dashboard vazio | Métricas ainda não chegaram | Gere tráfego (seção 5) e aguarde de 1 a 5 minutos |
| Alterei o código e o site não mudou | As instâncias usam a versão baixada na criação | Faça o **Instance refresh** (seção 7) |
