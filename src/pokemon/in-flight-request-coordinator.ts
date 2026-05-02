export type InFlightRequestOperation<T> = () => Promise<T>;

export type InFlightRequestParams<T> = {
  key: string;
  operation: InFlightRequestOperation<T>;
};

export class InFlightRequestCoordinator {
  async run<T>({ key, operation }: InFlightRequestParams<T>): Promise<T> {
    void key;
    void operation;

    throw new Error('Not implemented yet');
  }
}
