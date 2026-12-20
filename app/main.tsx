import { Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Layout } from './Layout'
import { Context, useController } from './state'
function Root() {
  const c = useController()
  return (
    <Context.Provider value={c}>
      <Layout />
    </Context.Provider>
  )
}
class Boundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <main className="frame">
        <div className="empty panel">
          <h2>Панель не загрузилась</h2>
          <p>Данные игры сохраняются на сервере. Обновите страницу для продолжения.</p>
          <button className="btn sun" onClick={() => location.reload()}>
            Обновить
          </button>
          <a className="btn light" href="/">
            Вернуться в лобби
          </a>
        </div>
      </main>
    ) : (
      this.props.children
    )
  }
}
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <Root />
  </Boundary>,
)
