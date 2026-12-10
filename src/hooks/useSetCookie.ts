//存储cookie的普通工具函数（不是 Hook，不要用 use 前缀，避免违反 Hooks 规则）
export function setCookie(cookie: string) {
  localStorage.setItem("cookie", cookie)
}

export function getCookie(): string | null {
  return localStorage.getItem("cookie")
}

export function clearCookie() {
  localStorage.removeItem("cookie")
}