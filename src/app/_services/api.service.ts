import { inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, finalize, map } from 'rxjs/operators';
import {
  CheckDataRequest,
  CheckDataResults,
  CheckGroup,
  ClioCheck,
  DatasetRun,
  DownloadRequest
} from '../_models';
import { apiSettings } from '../../environments/apisettings';

@Injectable({ providedIn: 'root' })
export class APIService {
  private readonly http = inject(HttpClient);
  readonly isDownloading = signal(false);
  readonly isLoading = signal(false);

  /** groupChecksByDatasetId
   *  maps array entries - keys by dataset id,
   *  initialises the opened and percentLinksInOperation fields
   **/
  groupChecksByDatasetId(results: Array<ClioCheck>): {
    [key: string]: CheckGroup;
  } {
    const res: { [key: string]: CheckGroup } = {};

    results.forEach((run: ClioCheck) => {
      res[run.datasetId] = {
        list: [run],
        opened: false,
        percentLinksInOperation: run.percentLinksInOperation
      };
    });

    return res;
  }

  getFilteredClioChecks(
    request: CheckDataRequest
  ): Observable<CheckDataResults> {
    this.isLoading.set(true);
    const originFilters = request.filters || {};
    const toArray = (val: unknown): string[] => (Array.isArray(val) ? val : []);

    const reshapedPayload = {
      filters: {
        provider: toArray(originFilters.provider),
        dataProvider: toArray(originFilters.dataProvider),
        datasetId: toArray(originFilters.datasetId),
        datasetName: toArray(originFilters.datasetName),
        dateFrom:
          typeof originFilters.dateFrom === 'string'
            ? originFilters.dateFrom
            : '2026-01-01',
        dateTo:
          typeof originFilters.dateTo === 'string'
            ? originFilters.dateTo
            : '2026-12-31',
        percentLinksInOperationFrom: Number(
          originFilters.percentLinksInOperationFrom || 0
        )
      },
      pagination: {
        offset: Number(originFilters.offset || 0),
        limit: Number(originFilters.limit || 25)
      }
    };

    return this.http
      .post<CheckDataResults>(
        `${apiSettings.serverAPI}/datasets`,
        reshapedPayload
      )
      .pipe(
        map((cdr: CheckDataResults) => {
          const rawResponse = cdr as unknown as Record<string, unknown>;
          const rawDatasets = (rawResponse['datasets'] ||
            cdr.results ||
            []) as Array<Record<string, unknown>>;

          const mappedResults: ClioCheck[] = rawDatasets.map((dataset) => ({
            datasetId: String(dataset['datasetId'] || 'N/A'),
            datasetName: String(dataset['datasetName'] || 'Unnamed Dataset'),
            datasetSize: Number(dataset['datasetSize'] || 0),
            datasetLastIndex: String(
              dataset['datasetLastIndex'] || '2026-01-01'
            ),
            provider: String(dataset['provider'] || 'N/A'),
            dataProvider: String(dataset['dataProvider'] || 'N/A'),
            percentLinksInOperation: Number(
              dataset['percentLinksInOperation'] || 0
            ),
            id:
              Number(dataset['datasetId']) || Math.floor(Math.random() * 10000),
            date: String(
              dataset['datasetLastIndex'] || new Date().toISOString()
            )
          }));

          this.isLoading.set(false);

          return {
            filterOptions: {
              provider: cdr.filterOptions?.['provider'] ?? [],
              dataProvider: cdr.filterOptions?.['dataProvider'] ?? []
            },
            results: mappedResults,
            pagination: cdr.pagination
          };
        })
      );
  }

  download(data: string, downloadName: string): void {
    const anchor = document.createElement('a');
    anchor.className = 'download-anchor';
    anchor.href = window.URL.createObjectURL(
      new Blob([data], { type: 'text/csv;charset=utf-8' })
    );
    anchor.download = downloadName;
    document.body.appendChild(anchor);
    anchor.click();
    window.URL.revokeObjectURL(anchor.href);
    anchor.remove();
  }

  getDownload(request: DownloadRequest): void {
    this.isDownloading.set(true);
    this.http
      .post(`${apiSettings.serverAPI}/runs/links/export`, request, {
        responseType: 'text'
      })
      .pipe(
        catchError(() => of('CSV_DOWNLOAD')),
        finalize(() => this.isDownloading.set(false))
      )
      .subscribe((data) => {
        this.download(data, 'clio_report');
      });
  }

  /**
   * Fetches the complete run execution history for a given dataset on-demand.
   * Seamlessly builds fully-populated, type-safe ClioCheck array entries
   * using real parent metadata context parameters.
   */
  getDatasetRuns(
    datasetId: string,
    datasetName: string,
    provider: string,
    dataProvider: string
  ): Observable<ClioCheck[]> {
    return this.http
      .get<DatasetRun[]>(`${apiSettings.serverAPI}/runs`, {
        params: { datasetId }
      })
      .pipe(
        map((rawRuns) =>
          (Array.isArray(rawRuns) ? rawRuns : []).map((run) => ({
            datasetId,
            datasetName,
            provider,
            dataProvider,
            id: Number(run.runId),
            date: run.startingTime,
            percentLinksInOperation: Number(run.percentLinksInOperation || 0)
          }))
        )
      );
  }
}
