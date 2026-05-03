import { Logger } from '@nestjs/common';

const enableLogs = process.env.ENABLE_TEST_LOGS === 'true';

if (!enableLogs) {
    beforeAll(() => {
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => { });
        jest.spyOn(Logger.prototype, 'error').mockImplementation(() => { });
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => { });
        jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => { });
        jest.spyOn(Logger.prototype, 'verbose').mockImplementation(() => { });
    })
};