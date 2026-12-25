import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import App from './App'
import { fakeAudio, fakeGps, fakeServer, northOf, PAULISTA } from './test/fakes'

const USER_ID = 'c0a80123-4567-4890-8123-456789abcdef'
const home = (over = {}) => ({ id: 'casa', userId: USER_ID, name: 'Casa', status: 'ACTIVE', radiusMeters: 200, ...PAULISTA, ...over })

let audio
beforeEach(() => { audio = fakeAudio() })

async function open({ alarms = [], at = northOf(PAULISTA, 955), gpsError = null } = {}) {
  const server = fakeServer(alarms)
  const gps = fakeGps(at, gpsError)
  render(<App />)
  await act(async () => {})
  return { server, gps }
}
const island = () => document.querySelector('.island-head').textContent
const alertName = () => document.querySelector('.alarm-destination')?.textContent
const button = (name) => screen.getByRole('button', { name })
// uns 630 m ao norte da pessoa: em cima dela, o alarme tocaria assim que fosse salvo
const pickOnMap = () => fireEvent.click(document.querySelector('.leaflet-container'), { clientX: 400, clientY: 10 })

describe('chegada pelo GPS', () => {
  test('toca sozinho ao entrar no raio e o alarme sai da lista', async () => {
    const { server, gps } = await open({ alarms: [home()] })
    expect(island()).toBe('955 maté Casa')

    await gps.move(northOf(PAULISTA, 300))
    expect(alertName()).toBeUndefined()

    await gps.move(northOf(PAULISTA, 150))
    expect(alertName()).toBe('Casa')
    expect(screen.getByText('150 m')).toBeTruthy()
    expect(server.alarms[0].status).toBe('TRIGGERED')
    expect(island()).toBe('Nenhum alarme')
    await waitFor(() => expect(audio.beeps).toBeGreaterThan(0))
  })

  test('dispensar fecha, e andar dentro do raio não toca de novo', async () => {
    const { gps } = await open({ alarms: [home()] })
    await gps.move(PAULISTA)
    await userEvent.click(button('Dispensar alarme'))
    expect(alertName()).toBeUndefined()

    await gps.move(northOf(PAULISTA, 50))
    expect(alertName()).toBeUndefined()
  })

  test('sem rede toca igual, uma vez só, e avisa o servidor quando ela volta', async () => {
    const { server, gps } = await open({ alarms: [home()] })
    server.down.add('location-reports')

    await gps.move(PAULISTA)
    expect(alertName()).toBe('Casa')
    await userEvent.click(button('Dispensar alarme'))
    await gps.move(northOf(PAULISTA, 5))
    expect(alertName()).toBeUndefined()
    expect(island()).toBe('5 maté Casa')

    server.down.clear()
    await gps.move(northOf(PAULISTA, 6))
    expect(server.alarms[0].status).toBe('TRIGGERED')
    expect(island()).toBe('Nenhum alarme')
  })

  test('só manda a posição quando anda 30 m', async () => {
    const { server, gps } = await open({ alarms: [home()] })
    expect(server.reports).toHaveLength(1)
    await gps.move(northOf(PAULISTA, 940))
    expect(server.reports).toHaveLength(1)
    await gps.move(northOf(PAULISTA, 920))
    expect(server.reports).toHaveLength(2)
  })

  test('sem alarme ligado não manda a posição de ninguém', async () => {
    const { server, gps } = await open()
    await gps.move(PAULISTA)
    expect(server.reports).toHaveLength(0)
  })

  test('dois alarmes no mesmo ponto tocam juntos', async () => {
    const { gps } = await open({ alarms: [home(), home({ id: 'padaria', name: 'Padaria' })] })
    await gps.move(PAULISTA)
    expect(alertName()).toBe('Casa, Padaria')
  })

  test('ao sair da tela, desliga o GPS', async () => {
    const { gps } = await open()
    document.body.innerHTML = ''
    const { unmount } = render(<App />)
    await act(async () => {})
    unmount()
    expect(gps.clearWatch).toHaveBeenCalledWith(7)
  })
})

describe('ilha', () => {
  test('mostra o alarme mais próximo e lista todos', async () => {
    await open({ alarms: [home({ id: 'longe', name: 'Longe', ...northOf(PAULISTA, -4000) }), home()] })
    expect(island()).toBe('955 maté Casa')
    expect([...document.querySelectorAll('.armed-list strong')].map((e) => e.textContent)).toEqual(['Casa', 'Longe'])
    expect([...document.querySelectorAll('.armed-list b')].map((e) => e.textContent)).toEqual(['955 m', '4.96 km'])
  })

  test('"Ver no mapa" fecha a ilha', async () => {
    await open({ alarms: [home()] })
    fireEvent.click(document.querySelector('.island-head'))
    fireEvent.click(screen.getByText('Ver no mapa'))
    expect(document.querySelector('.island-head').getAttribute('aria-expanded')).toBe('false')
  })

  test('verificar agora: longe avisa, perto toca', async () => {
    const { gps } = await open({ alarms: [home()] })
    fireEvent.click(document.querySelector('.island-head'))

    await userEvent.click(button('Verificar agora'))
    expect(screen.getByText('Ainda não chegou no ponto do alarme.')).toBeTruthy()

    gps.position = PAULISTA
    await userEvent.click(button('Verificar agora'))
    expect(alertName()).toBe('Casa')
  })

  test('verificar agora sem GPS explica o motivo', async () => {
    const { gps } = await open({ alarms: [home()] })
    fireEvent.click(document.querySelector('.island-head'))
    gps.error = 3
    await userEvent.click(button('Verificar agora'))
    expect(screen.getByText('Tempo esgotado ao obter localização.')).toBeTruthy()
  })
})

describe('localização', () => {
  test.each([
    [1, 'Permita o acesso à localização.'],
    [2, 'Não foi possível obter sua localização.'],
    [3, 'Tempo esgotado ao obter localização.'],
  ])('erro %i explica o motivo', async (code, text) => {
    await open({ gpsError: code })
    expect(island()).toBe('Sem localização')
    expect(document.querySelector('.msg.error').textContent).toContain(text)
  })

  test('tentar de novo recupera', async () => {
    const { gps } = await open({ gpsError: 1 })
    gps.error = null
    await userEvent.click(document.querySelector('.link-btn'))
    expect(island()).toBe('Nenhum alarme')
    expect(document.querySelector('.msg.error')).toBeNull()
  })

  test('aparelho sem GPS', async () => {
    fakeServer()
    vi.stubGlobal('navigator', Object.create(window.navigator, { geolocation: { value: undefined } }))
    render(<App />)
    await act(async () => {})
    expect(screen.getByText(/Geolocalização não disponível/)).toBeTruthy()
  })
})

describe('CEP', () => {
  const type = (value) => userEvent.type(screen.getByLabelText('CEP'), value)

  test('acha a região e define o destino', async () => {
    const { server } = await open()
    server.cep = { logradouro: 'Avenida Paulista', bairro: 'Bela Vista', localidade: 'São Paulo', uf: 'SP' }
    server.geocode = [{ lat: String(PAULISTA.latitude), lon: String(PAULISTA.longitude) }]

    await type('01310100')

    expect(screen.getByLabelText('CEP').value).toBe('01310-100')
    expect(await screen.findByText('Região encontrada: Avenida Paulista, Bela Vista, São Paulo, SP')).toBeTruthy()
    expect(document.querySelector('.distance-value').textContent).toBe('955 m')
    expect(button('Salvar alarme').disabled).toBe(false)
  })

  test.each(['vazio', 'fora do ar'])('com o mapa de endereços %s, pede para marcar o ponto', async (how) => {
    const { server } = await open()
    server.cep = { localidade: 'São Paulo', uf: 'SP' }
    if (how === 'fora do ar') server.down.add('nominatim')
    await type('01310100')
    expect(await screen.findByText('São Paulo, SP. Marque o ponto exato no mapa.')).toBeTruthy()
    expect(button('Salvar alarme').disabled).toBe(true)
  })

  test('CEP que não existe, e a mensagem some ao apagar', async () => {
    const { server } = await open()
    server.cep = { erro: true }
    await type('99999999')
    expect(await screen.findByText('CEP não encontrado.')).toBeTruthy()

    await type('{Backspace}')
    expect(screen.queryByText('CEP não encontrado.')).toBeNull()
  })

  test('serviço de CEP fora do ar', async () => {
    await open()
    await type('01310100')
    expect(await screen.findByText('Falha ao consultar CEP.')).toBeTruthy()
  })
})

describe('salvar alarme', () => {
  test('marca no mapa, ajusta e salva', async () => {
    const { server } = await open()
    await userEvent.click(button('Marcar destino no mapa'))
    expect(screen.getByText('Toque no mapa para definir o destino')).toBeTruthy()

    pickOnMap()
    expect(screen.queryByText('Toque no mapa para definir o destino')).toBeNull()
    fireEvent.change(screen.getByLabelText('Raio do alarme'), { target: { value: '500' } })
    expect(document.querySelector('.radius-value').textContent).toBe('500 m')
    await userEvent.type(screen.getByLabelText('Nome do local (opcional)'), 'Trabalho')
    await userEvent.click(button('Salvar alarme'))

    expect(server.alarms).toHaveLength(1)
    expect(server.alarms[0]).toMatchObject({ userId: USER_ID, name: 'Trabalho', radiusMeters: 500 })
    expect(screen.getByText(/Alarme salvo/)).toBeTruthy()
    expect(screen.getByLabelText('Nome do local (opcional)').value).toBe('')
    expect(document.querySelector('.island-detail').textContent).toBe('até Trabalho')
  })

  test('sem nome usa "Meu destino"', async () => {
    const { server } = await open()
    pickOnMap()
    await userEvent.click(button('Salvar alarme'))
    expect(server.alarms[0].name).toBe('Meu destino')
  })

  test('se falhar, avisa e não perde o que foi preenchido', async () => {
    const { server } = await open()
    pickOnMap()
    await userEvent.type(screen.getByLabelText('Nome do local (opcional)'), 'Trabalho')
    server.down.add('/alarms')
    await userEvent.click(button('Salvar alarme'))

    expect(screen.getByText('Não foi possível salvar. sem rede')).toBeTruthy()
    expect(screen.getByLabelText('Nome do local (opcional)').value).toBe('Trabalho')
    expect(button('Salvar alarme').disabled).toBe(false)
  })
})

describe('simulação', () => {
  async function simulate() {
    vi.useFakeTimers()
    fireEvent.click(screen.getByText('Simular chegada na Av. Paulista'))
    await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
  }

  test('toca sem gastar o alarme real no mesmo lugar', async () => {
    const { server } = await open({ alarms: [home()] })
    await simulate()

    expect(alertName()).toBe('Av. Paulista, São Paulo')
    expect(server.alarms.find((a) => a.id === 'casa').status).toBe('ACTIVE')
    expect(island()).toBe('SimulaçãoAv. Paulista')
    expect(document.querySelector('.demo-log').textContent).toContain('ALARME DISPAROU! (1 alarme)')

    fireEvent.click(screen.getByText('Dispensar alarme'))
    fireEvent.click(screen.getByText('Voltar para minha localização'))
    expect(island()).toBe('955 maté Casa')
  })

  test('backend fora do ar mostra a falha e libera o botão', async () => {
    const { server } = await open()
    server.down.add('/alarms')
    await simulate()
    expect(document.querySelector('.msg.error').textContent).toBe('Falha na simulação: sem rede')
    expect(screen.getByText('Simular chegada na Av. Paulista').disabled).toBe(false)
  })

  test('sem o estado do serviço a simulação continua', async () => {
    const { server } = await open()
    server.down.add('service-state')
    await simulate()
    expect(alertName()).toBe('Av. Paulista, São Paulo')
  })
})

describe('som', () => {
  // o contexto de áudio é um só por página: aqui o módulo começa do zero
  test('avisa que está bloqueado e "Testar som" libera', async () => {
    vi.resetModules()
    const { default: FreshApp } = await import('./App')
    fakeServer([home()])
    fakeGps(northOf(PAULISTA, 955))
    render(<FreshApp />)
    await act(async () => {})
    expect(document.querySelector('.armed').className).toContain('muted-sound')

    fireEvent.click(screen.getByText('Testar som'))
    await act(async () => {})
    expect(document.querySelector('.armed').className).not.toContain('muted-sound')
    expect(audio.beeps).toBe(4)
  })
})
