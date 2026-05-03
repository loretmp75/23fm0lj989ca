export type InFlightRequestOperation<T> = () => Promise<T>;

export type InFlightRequestParams<T> = {
  key: string;
  operation: InFlightRequestOperation<T>;
};

export class InFlightRequestCoordinator {
  private readonly inFlightOperations = new Map<string, Promise<unknown>>();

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
