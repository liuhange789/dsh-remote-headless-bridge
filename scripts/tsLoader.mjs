export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && specifier.endsWith('.js')) {
    try {
      return await nextResolve(specifier, context);
    } catch {
      const tsSpec = specifier.slice(0, -3) + '.ts';
      return nextResolve(tsSpec, context);
    }
  }
  return nextResolve(specifier, context);
}