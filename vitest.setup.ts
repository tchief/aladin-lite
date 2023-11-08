// Use the canvas mock, should support webgl2 canvas 
import 'vitest-webgl-canvas-mock';
import fetch, {
    Blob,
    blobFrom,
    blobFromSync,
    File,
    fileFrom,
    fileFromSync,
    FormData,
    Headers,
    Request,
    Response,
  } from 'node-fetch'

// Mock the fetch
/*import createFetchMock from 'vitest-fetch-mock';
import { vi } from 'vitest';

const fetchMocker = createFetchMock(vi);

// adds the 'fetchMock' global variable and rewires 'fetch' global to call 'fetchMock' instead of the real implementation
fetchMocker.enableMocks();

// changes default behavior of fetchMock to use the real 'fetch' implementation and not mock responses
fetchMocker.dontMock();*/
if (!global.fetch) {
    global.fetch = fetch;
    global.Headers = Headers
    global.Request = Request
    global.Response = Response
}

