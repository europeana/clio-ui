import { apiSettings } from '../../environments/apisettings';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  provideHttpClient,
  withInterceptorsFromDi
} from '@angular/common/http';

import { firstValueFrom } from 'rxjs';

import { CheckDataRequest, ClioCheck, DownloadRequest } from '../_models';
import { APIService } from './';

describe('API Service', () => {
  let service: APIService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(APIService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  it('should create', () => {
    expect(service).toBeTruthy();
  });

  it('should group the runs by dataset id', () => {
    const grouped = service.groupChecksByDatasetId([
      {
        id: 1,
        datasetId: '1',
        percentLinksInOperation: 10
      },
      {
        id: 1,
        datasetId: '1',
        percentLinksInOperation: 10
      },
      {
        id: 1,
        datasetId: '2',
        percentLinksInOperation: 10
      }
    ] as unknown as Array<ClioCheck>);
    expect(grouped).toBeTruthy();
  });

  it('should get the filtered reports', async () => {
    const mockRequest = {
      filters: {
        provider: ['AWS'],
        dataProvider: ['Europeana'],
        datasetId: ['71'],
        datasetName: ['ArchiveExpress'],
        excludedDatasetId: ['99'],
        dateFrom: '2026-06-01',
        dateTo: '2026-08-31',
        percentLinksInOperationFrom: 20,
        percentLinksInOperationTo: 80,
        offset: 50,
        limit: 10
      }
    } as unknown as CheckDataRequest;

    const reportsPromise = firstValueFrom(
      service.getFilteredClioChecks(mockRequest)
    );
    const url = `${apiSettings.serverAPI}/datasets`;
    const req = httpTesting.expectOne(url);
    const sentBody = req.request.body;
    expect(sentBody.filters.provider).toEqual(['AWS']);
    expect(sentBody.filters.dateFrom).toBe('2026-06-01');
    expect(sentBody.filters.percentLinksInOperationFrom).toBe(20);
    expect(sentBody.pagination.offset).toBe(50);

    req.flush({ filterOptions: {}, results: [] });
    await reportsPromise;
    httpTesting.verify();
  });

  it('should get the filtered reports (missing or invalid)', async () => {
    const mockRequest = {
      filters: {
        provider: 'not-an-array',
        dataProvider: null,
        datasetId: undefined,
        datasetName: {},
        excludedDatasetId: 42,
        dateFrom: 12345,
        dateTo: null,
        percentLinksInOperationFrom: '',
        percentLinksInOperationTo: '',
        offset: '',
        limit: ''
      }
    } as unknown as CheckDataRequest;

    const reportsPromise = firstValueFrom(
      service.getFilteredClioChecks(mockRequest)
    );

    const url = `${apiSettings.serverAPI}/datasets`;
    const req = httpTesting.expectOne(url);

    const sentBody = req.request.body;
    expect(sentBody.filters.provider).toEqual([]);
    expect(sentBody.filters.dataProvider).toEqual([]);
    expect(sentBody.filters.datasetId).toEqual([]);
    expect(sentBody.filters.datasetName).toEqual([]);

    expect(sentBody.filters.dateFrom).toBe('2026-01-01');
    expect(sentBody.filters.dateTo).toBe('2026-12-31');
    expect(sentBody.filters.percentLinksInOperationFrom).toBe(0);

    expect(sentBody.filters.excludedDatasetId).toBeUndefined();
    expect(sentBody.filters.percentLinksInOperationTo).toBeUndefined();

    expect(sentBody.pagination.offset).toBe(0);
    expect(sentBody.pagination.limit).toBe(25);

    req.flush({ filterOptions: {}, results: [] });
    await reportsPromise;
    httpTesting.verify();
  });

  it('should map the filtered reports', async () => {
    const mockChecksPayload = [
      {
        runId: 101,
        percentLinksInOperation: 95,
        startingTime: '2026-10-16'
      }
    ];

    const checksPromise = firstValueFrom(
      service.getDatasetRuns('DS-1', 'Name', 'Prov', 'DataProv')
    );

    const url = `${apiSettings.serverAPI}/runs?datasetId=DS-1`;
    const req = httpTesting.expectOne(url);

    req.flush(mockChecksPayload);
    httpTesting.verify();

    const checks = await checksPromise;

    expect(checks).toHaveLength(1);
    expect(checks[0].id).toBe(101);
    expect(checks[0].datasetName).toBe('Name');
  });

  it('should map populated and fallback dataset fields and runs', async () => {
    // 1. getFilteredClioChecks mapping (populated item + empty fallback item + filterOptions)
    const datasetsPromise = firstValueFrom(
      service.getFilteredClioChecks({} as CheckDataRequest)
    );

    const datasetsReq = httpTesting.expectOne(
      `${apiSettings.serverAPI}/datasets`
    );
    datasetsReq.flush({
      datasets: [
        {
          datasetId: '42',
          datasetName: 'Populated Set',
          datasetSize: 12,
          datasetLastIndex: '2026-05-10',
          provider: 'ProvA',
          dataProvider: 'DataProvB',
          percentLinksInOperation: 88
        },
        {}
      ],
      filterOptions: {
        provider: ['ProvA'],
        dataProvider: ['DataProvB']
      }
    });

    const mapped = await datasetsPromise;
    expect(mapped.results).toHaveLength(2);
    expect(mapped.results[0]).toMatchObject({
      id: 42,
      datasetId: '42',
      datasetName: 'Populated Set',
      datasetSize: 12,
      datasetLastIndex: '2026-05-10',
      date: '2026-05-10',
      provider: 'ProvA',
      dataProvider: 'DataProvB',
      percentLinksInOperation: 88
    });
    expect(mapped.results[1]).toMatchObject({
      datasetId: 'N/A',
      datasetName: 'Unnamed Dataset',
      datasetSize: 0,
      datasetLastIndex: '2026-01-01',
      provider: 'N/A',
      dataProvider: 'N/A',
      percentLinksInOperation: 0
    });

    expect(mapped.filterOptions).toEqual({
      provider: ['ProvA'],
      dataProvider: ['DataProvB']
    });

    // 2. getDatasetRuns fallback branches (missing score + non-array payload)
    const runsPromise = firstValueFrom(
      service.getDatasetRuns('DS-1', 'Name', 'Prov', 'DataProv')
    );
    const runsReq = httpTesting.expectOne(
      `${apiSettings.serverAPI}/runs?datasetId=DS-1`
    );
    runsReq.flush([{ runId: '102', startingTime: '2026-10-17' }]);
    const runs = await runsPromise;
    expect(runs[0]).toEqual({
      id: 102,
      datasetId: 'DS-1',
      datasetName: 'Name',
      provider: 'Prov',
      dataProvider: 'DataProv',
      date: '2026-10-17',
      percentLinksInOperation: 0
    });

    const emptyRunsPromise = firstValueFrom(
      service.getDatasetRuns('DS-1', 'Name', 'Prov', 'DataProv')
    );
    const emptyRunsReq = httpTesting.expectOne(
      `${apiSettings.serverAPI}/runs?datasetId=DS-1`
    );
    emptyRunsReq.flush(null);
    expect(await emptyRunsPromise).toEqual([]);

    httpTesting.verify();
  });

  it('should get the download', () => {
    const url = `${apiSettings.serverAPI}/runs/links/export`;
    const mockRequest = {
      filterOptions: {},
      excluded_check_ids: []
    } as unknown as DownloadRequest;

    service.getDownload(mockRequest);

    const req = httpTesting.expectOne(url);

    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(mockRequest);
    req.flush('csv');
    httpTesting.verify();
  });

  it('should get the download (error)', () => {
    const url = `${apiSettings.serverAPI}/runs/links/export`;
    const mockRequest = {
      filterOptions: {},
      excluded_check_ids: []
    } as unknown as DownloadRequest;
    const downloadSpy = jest
      .spyOn(service, 'download')
      .mockImplementation(() => undefined);
    service.getDownload(mockRequest);
    const req = httpTesting.expectOne(url);
    req.flush('Server Error', { status: 500, statusText: 'Server Error' });
    expect(downloadSpy).toHaveBeenCalledWith('CSV_DOWNLOAD', 'clio_report');
    httpTesting.verify();
  });
});
