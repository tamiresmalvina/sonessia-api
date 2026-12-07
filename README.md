 <table align="center" border="0">
  <tr>
    <td valign="middle"><img src="assets/sonessia-logo.svg" width="50" height="50" alt="Logo Sonessia"></td>
    <td valign="middle"><h1>Sonessia</h1></td>
  </tr>
</table>

<p align="center">Crie e reproduza ambientes sonoros personalizados para acompanhar diferentes momentos do dia.</p>

<p align="center">
  <a href="https://sonessia.com.br/">Acessar a plataforma</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/tamiresmalvina/sonessia-frontend">Conhecer o frontend</a>
</p>

Este repositório apresenta o backend da Sonessia: a API responsável por processar as operações da plataforma e persistir seus dados.

## Sobre o projeto

A Sonessia é uma plataforma web gratuita para criação e reprodução de ambientes sonoros personalizados. Ela reúne sons que podem ser combinados para compor experiências adequadas a diferentes momentos, como foco, descanso e relaxamento.

A plataforma busca tornar simples a criação de uma atmosfera sonora própria, com controle sobre a composição e a reprodução dos sons. O backend dá suporte às contas, aos catálogos e aos ambientes utilizados nessa experiência.

## Funcionalidades

Na plataforma, é possível:

- Combinar diferentes sons e ajustar o volume de cada faixa;
- Criar, salvar e organizar ambientes sonoros personalizados em coleções;
- Explorar ambientes sonoros predefinidos;
- Controlar a reprodução e usar o temporizador.

O backend fornece os recursos de API para contas, catálogo de áudios e categorias, ambientes sonoros, coleções e histórico de reprodução. A interface de mixagem e o temporizador fazem parte do frontend.

## Tecnologias utilizadas

| Tecnologia     | Papel no backend                                                    |
| -------------- | ------------------------------------------------------------------- |
| **Node.js 24** | Ambiente de execução da API.                                        |
| **TypeScript** | Implementação tipada dos módulos do backend.                        |
| **Express 5**  | Aplicação HTTP, middlewares e composição das rotas.                 |
| **PostgreSQL** | Banco relacional para os dados da plataforma.                       |
| **Prisma 7**   | Mapeamento dos modelos e acesso ao banco, com `@prisma/adapter-pg`. |
| **Vitest**     | Execução e organização da suíte automatizada.                       |
| **Supertest**  | Exercício das rotas HTTP nos testes.                                |

O projeto também utiliza Zod para validação de dados, JWT e Argon2id nos fluxos de autenticação. Para o desenvolvimento local, utiliza o Mailpit na captura e visualização dos e-mails enviados pela aplicação.

## Arquitetura e organização do backend

A API recebe as requisições do frontend, aplica middlewares de segurança, CORS, autenticação e validação, e encaminha cada operação pelas rotas aos controllers e services. Os services concentram as regras da aplicação e acessam o PostgreSQL por meio do cliente Prisma. Também são responsáveis pelas integrações com serviços externos, como o armazenamento de mídia e o envio de e-mails.

```mermaid
flowchart LR
    FE[Frontend Sonessia] -->|HTTP e JSON| API[API Express]
    API --> MW[Middlewares]
    MW --> RT[Rotas]
    RT --> CT[Controllers]
    CT --> SV[Services]

    SV --> PR[Prisma 7 e adapter-pg]
    PR --> DB[(PostgreSQL)]

    SV --> CLOUD[Cloudinary - mídia]
    SV --> EMAIL[Serviço de e-mail]
    EMAIL --> MAILPIT[Mailpit - ambiente local]
    EMAIL --> RESEND[Resend - produção]
```

| Diretório ou arquivo | Responsabilidade                                                         |
| -------------------- | ------------------------------------------------------------------------ |
| `src/routes/`        | Rotas HTTP por domínio da aplicação.                                     |
| `src/controllers/`   | Tratamento das requisições e respostas.                                  |
| `src/services/`      | Regras de negócio, persistência e integrações.                           |
| `src/schemas/`       | Validação dos dados recebidos.                                           |
| `src/middlewares/`   | Autenticação, autorização, validação, segurança e limites de requisição. |
| `src/config/`        | Configuração e validação do ambiente e de serviços.                      |
| `src/utils/`         | Funções compartilhadas, como JWT, cookies, senhas e e-mail.              |
| `lib/prisma.ts`      | Instância compartilhada do cliente Prisma com adapter PostgreSQL.        |
| `prisma/`            | Schema, migrações e scripts de carga de dados.                           |
| `tests/`             | Testes da API e seus fluxos.                                             |

Entre os domínios atendidos estão autenticação e sessões, áudios, categorias, ambientes sonoros, coleções, dashboard e histórico de reprodução. O armazenamento de arquivos de áudio e imagem é integrado ao Cloudinary, enquanto os dados estruturados são mantidos no PostgreSQL.

## Integração com o frontend

O frontend web consome a API Express por requisições HTTP. O backend organiza as operações em rotas e serviços, valida entradas, aplica as regras de acesso e retorna os dados necessários à interface. A API também dá suporte a operações de conta, gerenciamento de ambientes e coleções, além do registro do histórico de reprodução.

O CORS da aplicação aceita a origem configurada para o frontend e habilita credenciais para os fluxos que utilizam cookies. O frontend está em um repositório independente: [sonessia-frontend](https://github.com/tamiresmalvina/sonessia-frontend).

## Infraestrutura e implantação

A Sonessia utiliza serviços externos para hospedagem, persistência de dados, armazenamento de arquivos e envio de e-mails.

| Serviço        | Utilização                                   |
| -------------- | -------------------------------------------- |
| **Render**     | Hospedagem e execução do backend.            |
| **Vercel**     | Hospedagem do frontend.                      |
| **Neon**       | Hospedagem do banco de dados PostgreSQL.     |
| **Cloudinary** | Armazenamento de arquivos de áudio e imagem. |
| **Resend**     | Envio de e-mails em produção.                |

A aplicação está disponível em [sonessia.com.br](https://sonessia.com.br/).

## Testes

A suíte utiliza Vitest e Supertest para verificar rotas, autenticação, regras de negócio e integrações. Também são utilizados testes com PostgreSQL e recursos voltados ao isolamento do banco de teste.

## Licença

Todos os direitos são reservados. Conforme o arquivo [LICENSE](LICENSE), o código-fonte está disponibilizado publicamente apenas para consulta e visualização. A disponibilização pública não concede licença ou autorização para uso do código.
