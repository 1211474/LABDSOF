# Backlog – Sprint 2

**Período:** 07/12/2026 - 03/01/2027
**Fonte:** ClickUp, Sprint 2 (07/12 - 03/01)
**Snapshot:** 06/12/2026
**Âmbito observado:** 16 itens, 59 pontos
**Estado observado:** 16 itens em `TO DO`

## Objetivo da sprint

Estender o produto com atalhos de pesquisa e contactos de emergência, filtros de acessibilidade e estado, avisos de validade, resposta a pedidos de apoio, gestão da validade e correção da informação publicada e histórico de alterações.

## Itens do backlog

| ID                                                        | História                                         | Pontos | MoSCoW | Estado | Responsável   |
| --------------------------------------------------------- | ------------------------------------------------ | -----: | ------ | ------ | ------------- |
| [US17](https://app.clickup.com/t/90122138845/1amdve29fhx) | Quick-access dashboard with 1-click searches     |      5 | Should | TO DO  | Não atribuído |
| [US18](https://app.clickup.com/t/90122138845/1amdve29fhy) | Filter by accessibility needs                    |      3 | Should | TO DO  | Não atribuído |
| [US19](https://app.clickup.com/t/90122138845/1amdve29fhz) | Filter by open or closed status                  |      2 | Could  | TO DO  | Não atribuído |
| [US20](https://app.clickup.com/t/90122138845/1amdve29fj0) | Warn when information has expired                |      3 | Should | TO DO  | Não atribuído |
| [US21](https://app.clickup.com/t/90122138845/1amdve29fj1) | Accept or decline a request                      |      3 | Should | TO DO  | Não atribuído |
| [US22](https://app.clickup.com/t/90122138845/1amdve29fj2) | See request status on the dashboard              |      3 | Should | TO DO  | Não atribuído |
| [US23](https://app.clickup.com/t/90122138845/1amdve29fj3) | Set validity period                              |      3 | Should | TO DO  | Não atribuído |
| [US24](https://app.clickup.com/t/90122138845/1amdve29fj4) | Correct or remove information                    |      3 | Should | TO DO  | Não atribuído |
| [US25](https://app.clickup.com/t/90122138845/1amdve29fj5) | Audit history of changes                         |      5 | Could  | TO DO  | Não atribuído |
| [US26](https://app.clickup.com/t/90122138845/1amdve29fj6) | Grant a family member access to a care profile   |      5 | Won't  | TO DO  | Não atribuído |
| [US27](https://app.clickup.com/t/90122138845/1amdve29fj7) | Set up the care profile on behalf of a caregiver |      3 | Won't  | TO DO  | Não atribuído |
| [US28](https://app.clickup.com/t/90122138845/1amdve29fj8) | Submit a community report                        |      5 | Won't  | TO DO  | Não atribuído |
| [US29](https://app.clickup.com/t/90122138845/1amdve29fj9) | Show community reports separate from Official    |      3 | Won't  | TO DO  | Não atribuído |
| [US30](https://app.clickup.com/t/90122138845/1amdve29fja) | Send to several people                           |      5 | Won't  | TO DO  | Não atribuído |
| [US31](https://app.clickup.com/t/90122138845/1amdve29fjb) | Choose next contact after a decline              |      3 | Won't  | TO DO  | Não atribuído |
| [US32](https://app.clickup.com/t/90122138845/1amdve29fjc) | Notify families of a closure                     |      5 | Won't  | TO DO  | Não atribuído |

## Distribuição por Release

| Grupo                          | Histórias        | Pontos |
| ------------------------------ | ---------------- | -----: |
| Release 2                      | US17-US25        |     30 |
| Release n / later              | US26-US32        |     29 |
| **Total observado no ClickUp** | **16 histórias** | **59** |

## Critérios de aceitação

Os critérios de aceitação das histórias US17-US25 foram definidos em [docs/geral.md](../geral.md#user-content-us17-quick-access-dashboard-with-1-click-searches) e replicados nas descrições correspondentes do ClickUp.

Cobertura principal:

- US17: atalhos de 1 clique, contactos de emergência e resultado humano em até 3 minutos.
- US18: filtragem por necessidades de acessibilidade e estado vazio útil.
- US19: filtragem por estado aberto/fechado sem inventar estado em tempo real.
- US20: aviso de informação expirada, frescura e ação `Call / Contact`.
- US21: aceitar/recusar pedidos com autorização no backend.
- US22: consulta dos próprios pedidos e respetivo estado no dashboard.
- US23: validade futura, validação e propriedade da organização.
- US24: correção/remover informação apenas pelo provider da organização.
- US25: histórico auditável, acesso restrito ao platform owner e ausência de dados sensíveis.

### Atualização pós-snapshot: antecipação de US27

> Nota de alteração posterior a 06/12/2026 (não altera os números observados no ClickUp na data do snapshot acima).

- **US27 — Set up the care profile on behalf of a caregiver** (3 pts) foi antecipada de `Won't` / Release n para **`Should` / Release 2** e implementada no âmbito do ramo `feature/us27-assisted-care-profile-setup`, com critérios de aceitação Given/When/Then em [docs/geral.md](../geral.md#user-content-us27-set-up-the-care-profile-on-behalf-of-a-caregiver).
- **Âmbito acordado (para validação da equipa na PR):** configuração acompanhada **na sessão autenticada do próprio cuidador** (assistente/guião passo a passo para perfil básico — nome de apresentação, telefone e zona aproximada — e contactos de emergência iniciais), com consentimento explícito do cuidador antes de gravar.
- **Fora de âmbito:** US26 (delegação de acesso entre contas / permissões de um familiar noutra conta) mantém-se `Won't` nesta release. Não foram criados novos endpoints, papéis nem tabelas de delegação.
- **Totais caso US27 seja formalmente integrada na Release 2 no ClickUp:** Release 2 passa a `US17-US25, US27` (**33 pts**) e Release n fica `US26, US28-US32` (**26 pts**), mantendo as mesmas 16 histórias e o total de 59 pts.
