export const rupees = (n: number) => {
  const value = Number(n)
  if (!Number.isFinite(value)) return '₹0'
  return '₹' + Math.round(value).toLocaleString('en-IN')
}

export const camelToKebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
