import { describe, expect, it, jest } from '@jest/globals';
import { InFlightRequestCoordinator } from './in-flight-request-coordinator';

describe('InFlightRequestCoordinator', () => {
  describe('run', () => {
    it('deduplicates concurrent operations for the same key', async () => {
      const coordinator = new InFlightRequestCoordinator();
      const operationDeferred = createDeferred<string>();
      const operation = jest
        .fn<() => Promise<string>>()
        .mockImplementation(async () => operationDeferred.promise);

      const firstRequest = coordinator.run({
        key: 'pokemon:mewtwo:base',
        operation,
      });
      const secondRequest = coordinator.run({
        key: 'pokemon:mewtwo:base',
        operation,
      });

      operationDeferred.resolve('hydrated');

      await expect(firstRequest).resolves.toBe('hydrated');
      await expect(secondRequest).resolves.toBe('hydrated');
      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('starts a fresh operation for the same key after a successful completion', async () => {
      const coordinator = new InFlightRequestCoordinator();
      const firstOperation = jest
        .fn<() => Promise<string>>()
        .mockResolvedValue('first-result');
      const secondOperation = jest
        .fn<() => Promise<string>>()
        .mockResolvedValue('second-result');

      await expect(
        coordinator.run({
          key: 'pokemon:mewtwo:base',
          operation: firstOperation,
        }),
      ).resolves.toBe('first-result');

      await expect(
        coordinator.run({
          key: 'pokemon:mewtwo:base',
          operation: secondOperation,
        }),
      ).resolves.toBe('second-result');

      expect(firstOperation).toHaveBeenCalledTimes(1);
      expect(secondOperation).toHaveBeenCalledTimes(1);
    });

    it('starts a fresh operation for the same key after a failed completion', async () => {
      const coordinator = new InFlightRequestCoordinator();
      const upstreamError = new Error('upstream unavailable');
      const firstOperation = jest
        .fn<() => Promise<string>>()
        .mockRejectedValue(upstreamError);
      const secondOperation = jest
        .fn<() => Promise<string>>()
        .mockResolvedValue('retry-result');

      await expect(
        coordinator.run({
          key: 'pokemon:mewtwo:base',
          operation: firstOperation,
        }),
      ).rejects.toThrow(upstreamError);

      await expect(
        coordinator.run({
          key: 'pokemon:mewtwo:base',
          operation: secondOperation,
        }),
      ).resolves.toBe('retry-result');

      expect(firstOperation).toHaveBeenCalledTimes(1);
      expect(secondOperation).toHaveBeenCalledTimes(1);
    });

    it('keeps in-flight operations isolated by key', async () => {
      const coordinator = new InFlightRequestCoordinator();
      const baseDeferred = createDeferred<string>();
      const translationDeferred = createDeferred<string>();
      const baseOperation = jest
        .fn<() => Promise<string>>()
        .mockImplementation(async () => baseDeferred.promise);
      const translationOperation = jest
        .fn<() => Promise<string>>()
        .mockImplementation(async () => translationDeferred.promise);

      const baseRequest = coordinator.run({
        key: 'pokemon:mewtwo:base',
        operation: baseOperation,
      });
      const translationRequest = coordinator.run({
        key: 'pokemon:mewtwo:translation',
        operation: translationOperation,
      });

      baseDeferred.resolve('base-result');
      translationDeferred.resolve('translation-result');

      await expect(baseRequest).resolves.toBe('base-result');
      await expect(translationRequest).resolves.toBe('translation-result');
      expect(baseOperation).toHaveBeenCalledTimes(1);
      expect(translationOperation).toHaveBeenCalledTimes(1);
    });
  });
});

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return {
    promise,
    resolve,
    reject,
  };
}
