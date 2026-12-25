// Keyboard moves specify a final index. A drop specifies the next row's ID,
// or no ID for the end. Both positions refer to the list without the source.
export function reorder<T extends { id: string }>(
  items: readonly T[], id: string, destination: number | string | undefined,
): T[] | undefined {
  const source = items.findIndex(item => item.id === id)
  if (source < 0) return
  const next = items.slice()
  const [item] = next.splice(source, 1)
  const index = typeof destination === 'number' ? destination :
    destination === undefined ? next.length : next.findIndex(row => row.id === destination)
  if (!Number.isInteger(index) || index < 0 || index > next.length || index === source) return
  next.splice(index, 0, item)
  return next
}
