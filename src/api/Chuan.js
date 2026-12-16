import request from '@/utils/request'

export const queryAllApi = () => { //查询所有菜品
  return request.get('/Chuan/dishes')
}
// 条件查询
export const queryApiFilter = (name, price) => { //条件查询
  return request.get('/Chuan/dishes/filter', { params: { name, price } })
}
// 根据id查询
export const queryinfoId = (id) => request.get(`/Chuan/dish/${id}`)
// 修改菜品
export const updateDish = (formData) => {
  return request.post('/Chuan/Updatadish', formData)
}
// 添加菜品
export const addDish = (formData) => {
  return request.post('/Chuan/dish', formData)
}
// 删除菜品
export const deleteDish = (id) => {
  return request.delete(`/Chuan/dish/${id}`)
}

// ai对话 流式SSE
export const aichat = async (question, onMessage, options = {}) => {
  const { signal } = options
  const url = `/api/Chuan/ai/chat?question=${encodeURIComponent(question)}`

  const loginData = JSON.parse(localStorage.getItem('loginToken') || '{}')
  const token = loginData?.token

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      token: token,
      'Cache-Control': 'no-cache',
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
    keepalive: true,
    mode: 'cors',
    signal,
  })

  if (!response.ok || !response.body) {
    throw new Error(`AI 请求失败: ${response.status} ${response.statusText}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')

  let buffer = ''
  let fullText = ''
  let stopped = false

  const handleEvent = (rawEvent) => {
    const lines = rawEvent.split(/\r?\n/)
    const dataLines = lines
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).replace(/^ /, ''))

    if (!dataLines.length) return
    const dataStr = dataLines.join('\n').trim()
    if (!dataStr) return
    if (dataStr === '[DONE]') { stopped = true; return }

    let payload
    try {
      payload = JSON.parse(dataStr)
    } catch {
      fullText += dataStr
      onMessage?.(dataStr, { done: false, fullText, eventType: 1 })
      return
    }

    const { eventDate, eventType } = payload || {}

    if (eventType === 2) { stopped = true; return }
    if (eventType === 3) {
      onMessage?.(eventDate, { done: false, fullText, eventType: 3 })
      return
    }
    if (eventType === 1) {
      if (eventDate == null) { stopped = true; return }
      const chunk = typeof eventDate === 'string' ? eventDate : JSON.stringify(eventDate)
      if (!chunk) return
      fullText += chunk
      onMessage?.(chunk, { done: false, fullText, eventType: 1 })
    }
  }

  try {
    while (!stopped) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      let sep
      while (!stopped && (sep = buffer.indexOf('\n\n')) !== -1) {
        const rawEvent = buffer.slice(0, sep)
        buffer = buffer.slice(sep + 2)
        if (rawEvent.trim()) handleEvent(rawEvent)
      }
    }
    if (!stopped && buffer.trim()) handleEvent(buffer)
  } catch (err) {
    if (err.name !== 'AbortError') throw err
  } finally {
    try { await reader.cancel() } catch { /* ignore */ }
    onMessage?.(null, { done: true, fullText })
  }
}