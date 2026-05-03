export type InFlightRequestOperation<T> = () => Promise<T>;

export type InFlightRequestParams<T> = {
  key: string;
  operation: InFlightRequestOperation<T>;
};

/**
 * Deduplicates concurrent asynchronous work identified by the same key.
 *
 * It is useful when multiple callers may request the same upstream operation at
 * the same time and the application should perform that work only once, then
 * share the same in-flight promise with every concurrent caller.
 *
 * Typical usage in this project is to prevent duplicate Pokemon hydration calls
 * while a cache miss or partial cache hydration is already in progress.
 *
 * Example:
 * ```ts
 * const coordinator = new InFlightRequestCoordinator();
 *
 * const first = coordinator.run({
 *   key: 'pokemon:mewtwo:base',
 *   operation: () => pokeApiClient.lookupPokemon({ name: 'mewtwo' }),
 * });
 *
 * const second = coordinator.run({
 *   key: 'pokemon:mewtwo:base',
 *   operation: () => pokeApiClient.lookupPokemon({ name: 'mewtwo' }),
 * });
 *
 * // Both callers await the same underlying promise.
 * const [firstResult, secondResult] = await Promise.all([first, second]);
 * ```
 *
 * Once the operation settles, whether it succeeds or fails, the key is cleared
 * so a later retry starts a fresh operation.
 */
export class InFlightRequestCoordinator {
  private readonly inFlightOperations = new Map<string, Promise<unknown>>();

  /**
   * Runs an async operation or joins the one already in flight for the same key.
   *
   * If no operation is currently running for `key`, this method starts one and
   * stores its promise. If another caller invokes `run` with the same key before
   * that promise settles, the existing promise is returned instead of starting a
   * second operation.
   *
   * This method does not cache completed results. It only coordinates concurrent
   * callers while the operation is still in progress.
   *
   * Example:
   * ```ts
   * const pokemon = await coordinator.run({
   *   key: 'pokemon:mewtwo:base',
   *   operation: () => pokemonQueryService.getPokemon('mewtwo'),
   * });
   * ```
   */
  async run<T>({ key, operation }: InFlightRequestParams<T>): Promise<T> {
    const existingOperation = this.inFlightOperations.get(key);

    if (existingOperation) {
      return existingOperation as Promise<T>;
    }

    const startedOperation = operation().finally(() => {
      this.inFlightOperations.delete(key);
    });

    this.inFlightOperations.set(key, startedOperation);

    return startedOperation;
  }
}
