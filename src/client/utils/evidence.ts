export async function verifySteps(
  count: number,
  read: (step: number) => Promise<Blob>,
  stopped: () => boolean,
) {
  const available: number[] = []
  const missing: number[] = []
  for (let step = 1; step <= count && !stopped(); step++) {
    let url = ''
    try {
      const file = await read(step)
      url = URL.createObjectURL(file)
      const image = new Image()
      image.src = url
      await image.decode()
      available.push(step)
    } catch {
      missing.push(step)
    } finally {
      if (url) URL.revokeObjectURL(url)
    }
  }
  return { available, missing }
}
