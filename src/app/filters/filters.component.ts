import { JsonPipe, KeyValuePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  model,
  ModelSignal,
  OnInit,
  signal
} from '@angular/core';

import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormControl,
  FormsModule,
  ReactiveFormsModule
} from '@angular/forms';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { of } from 'rxjs';
import { catchError, debounceTime } from 'rxjs/operators';

import { RenameFilterPipe } from '../_translate';
import { APIService } from '../_services';
import {
  fromCSL,
  fromInputSafeName,
  toInputSafeName
} from '../_helpers/date-helpers';
import { filterList } from '../_helpers/string-helpers';
import { CheckDataRequest, CheckDataResults, ClioInfo } from '../_models';
import { CheckboxComponent } from '../checkbox';
import { SliderComponent } from '../slider';

interface FilterForm {
  dateFrom: FormControl<string | null>;
  dateTo: FormControl<string | null>;
  percentLinksInOperationFrom: FormControl<number | null>;
  datasetName: FormControl<string | null>;
  datasetId: FormControl<string | null>;
}

@Component({
  selector: 'app-filters',
  templateUrl: './filters.component.html',
  styleUrls: ['./filters.component.scss'],
  imports: [
    CheckboxComponent,
    JsonPipe,
    KeyValuePipe,
    FormsModule,
    ReactiveFormsModule,
    RenameFilterPipe,
    SliderComponent
  ]
})
export class FiltersComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(APIService);
  private readonly destroyRef = inject(DestroyRef);

  public queryParamsSignal = toSignal(this.route.queryParams, {
    initialValue: {} as Params
  });

  hasMoreAvailable = signal(false);

  public readonly titleMarkup = computed<
    Array<{ label: string; fn?: () => void }>
  >(() => {
    const currentParams = this.queryParamsSignal();
    const queryKeys = Object.keys(currentParams).filter(
      (key) => !['offset', 'limit'].includes(key)
    );

    if (queryKeys.length === 0) {
      return [{ label: 'All checks' }];
    }

    const res: Array<{ label: string; fn?: () => void }> = [];

    queryKeys.forEach((key, index) => {
      const rawValues = Array.isArray(currentParams[key])
        ? currentParams[key]
        : [currentParams[key]];
      const values = rawValues.map((v) => fromInputSafeName(String(v)));

      if (key === 'dateFrom' || key === 'dateTo') {
        res.push(
          { label: key === 'dateFrom' ? 'from' : 'until' },
          { label: values[0], fn: () => this.removeParam(key) }
        );
        return;
      }

      if (index > 0) {
        res.push({ label: 'and' });
      }

      const explicitFormatters: Record<string, (val: string) => string> = {
        datasetId: (v) => `Dataset Id (${v})`,
        datasetName: (v) => `Dataset Name "${v}"`,
        percentLinksInOperationFrom: (v) => `Percent In Operation >= ${v}%`
      };

      if (explicitFormatters[key]) {
        res.push({
          label: explicitFormatters[key](values[0]),
          fn: () => this.removeParam(key)
        });
        return;
      }

      // Dynamic multi-value checkbox filters (e.g., provider, dataProvider)
      res.push({ label: key });
      rawValues.forEach((rawVal, i) => {
        if (i > 0) res.push({ label: 'or' });
        res.push({
          label: values[i],
          fn: () => this.removeParam(key, rawVal)
        });
      });
    });

    return res;
  });

  modelClioInfo: ModelSignal<ClioInfo> = model({
    datasetChecks: {},
    list: [],
    listLength: -1,
    listAverageScore: -1,
    filterOps: {},
    titleMarkup: []
  } as ClioInfo);

  optionFilters = signal<{ [key: string]: string }>({
    provider: '',
    dataProvider: ''
  });

  private navigateWithParams(queryParams: Params): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams
    });
  }

  public checkedOptions = computed<Record<string, Set<string>>>(() => {
    const currentParams = this.queryParamsSignal();
    const filterOps = this.modelClioInfo()?.filterOps;
    const result: Record<string, Set<string>> = {};

    if (!filterOps) return result;

    Object.keys(filterOps).forEach((fieldKey) => {
      const paramValue = currentParams[fieldKey];
      if (!paramValue) {
        result[fieldKey] = new Set();
        return;
      }

      const values = Array.isArray(paramValue) ? paramValue : [paramValue];
      result[fieldKey] = new Set(values.map((v) => String(v)));
    });

    return result;
  });

  public sortedFilterOptions = computed(() => {
    const clioInfo = this.modelClioInfo();
    const searchFilters = this.optionFilters();
    const checkedMap = this.checkedOptions();
    const result: { [key: string]: string[] } = {};

    if (!clioInfo?.filterOps) {
      return result;
    }

    Object.keys(clioInfo.filterOps).forEach((fieldKey) => {
      const rawOptions = clioInfo.filterOps[fieldKey] || [];
      const filtered = filterList(searchFilters[fieldKey] || '', rawOptions);
      const checkedSet = checkedMap[fieldKey];

      result[fieldKey] = [...filtered].sort((a, b) => {
        const aChecked = checkedSet?.has(a) ?? false;
        const bChecked = checkedSet?.has(b) ?? false;
        return Number(bChecked) - Number(aChecked);
      });
    });

    return result;
  });

  public updateOptionFilter(fieldKey: string, event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const value = inputElement?.value || '';

    this.optionFilters.update((oldFilters) => ({
      ...oldFilters,
      [fieldKey]: value
    }));
  }

  form = this.fb.group<FilterForm>({
    dateFrom: this.fb.control<string | null>(''),
    dateTo: this.fb.control<string | null>(''),
    percentLinksInOperationFrom: this.fb.control<number | null>(null),
    datasetName: this.fb.control<string | null>(''),
    datasetId: this.fb.control<string | null>('')
  });

  error?: HttpErrorResponse;

  ngOnInit(): void {
    this.route.queryParams
      .pipe(debounceTime(0), takeUntilDestroyed(this.destroyRef))
      .subscribe((qp) => {
        const datasetId = qp['datasetId'];
        const datasetName = qp['datasetName'];
        const percentLinksInOperation = qp['percentLinksInOperationFrom'];

        const dateFrom = qp['dateFrom'];
        const dateTo = qp['dateTo'];

        this.form.patchValue(
          {
            dateFrom: Array.isArray(dateFrom) ? dateFrom[0] : (dateFrom ?? ''),
            dateTo: Array.isArray(dateTo) ? dateTo[0] : (dateTo ?? ''),
            datasetId: Array.isArray(datasetId)
              ? datasetId[0]
              : (datasetId ?? ''),
            datasetName: Array.isArray(datasetName)
              ? datasetName[0]
              : (datasetName ?? ''),
            percentLinksInOperationFrom: percentLinksInOperation
              ? Number(percentLinksInOperation)
              : null
          },
          { emitEvent: false }
        );

        this.loadData();
      });
  }

  private removeParam(key: string, valueToRemove?: string): void {
    const updatedParams: Params = { ...this.queryParamsSignal(), offset: 0 };

    if (valueToRemove !== undefined) {
      const current = Array.isArray(updatedParams[key])
        ? updatedParams[key]
        : [updatedParams[key]];
      const remaining = current.filter((val: unknown) => val !== valueToRemove);

      if (remaining.length > 0) {
        updatedParams[key] = remaining;
      } else {
        delete updatedParams[key];
      }
    } else {
      delete updatedParams[key];
    }

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: updatedParams
    });
  }

  bumpPage(): void {
    const params = this.queryParamsSignal();
    const offset = Number(params['offset'] ?? 0);
    const limit = Number(params['limit'] ?? 25);
    this.navigateWithParams({ ...params, offset: offset + limit, limit });
  }

  dropPage(): void {
    const params = this.queryParamsSignal();
    const offset = Number(params['offset'] ?? 0);
    const limit = Number(params['limit'] ?? 25);
    this.navigateWithParams({
      ...params,
      offset: Math.max(0, offset - limit),
      limit
    });
  }

  /**
   * Serializes current form controls / active URL query parameters
   *
   * @returns {CheckDataRequest}
   */
  getDataServerDataRequest(): CheckDataRequest {
    const currentParams = this.queryParamsSignal();

    const filters: Record<string, string | number | string[]> = {
      percentLinksInOperationFrom: Number(
        this.form.value.percentLinksInOperationFrom ?? 0
      ),
      offset: Number(currentParams['offset'] ?? 0),
      limit: Number(currentParams['limit'] ?? 25),
      dateFrom: this.form.value.dateFrom ?? '',
      dateTo: this.form.value.dateTo ?? '',
      datasetName: this.form.value.datasetName
        ? [this.form.value.datasetName]
        : []
    };

    if (this.form.value.datasetId) {
      filters['datasetId'] = fromCSL(this.form.value.datasetId);
    }

    const explicitKeys = new Set([
      'offset',
      'limit',
      'percentLinksInOperationFrom',
      'datasetId',
      'datasetName',
      'dateFrom',
      'dateTo'
    ]);

    // Read all remaining dynamic checkbox parameters straight from the Signal state
    Object.keys(currentParams).forEach((key) => {
      if (explicitKeys.has(key)) {
        return;
      }

      const rawValues = currentParams[key];
      const valueArray = Array.isArray(rawValues) ? rawValues : [rawValues];

      filters[key] = valueArray.map((val) => fromInputSafeName(String(val)));
    });

    return { filters } as CheckDataRequest;
  }

  loadData(): void {
    this.error = undefined;

    this.api
      .getFilteredClioChecks(this.getDataServerDataRequest())
      .pipe(
        catchError((err: HttpErrorResponse) => {
          this.error = err;
          return of({
            results: [],
            filterOptions: {}
          } as unknown as CheckDataResults);
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((checkDataResults: CheckDataResults) => {
        const list = checkDataResults.results || [];
        const filterOps = checkDataResults.filterOptions || {};
        const pagination = checkDataResults.pagination || {};

        const cleanOps = { ...filterOps };
        delete cleanOps['datasetId'];
        delete cleanOps['datasetName'];
        delete cleanOps['dateFrom'];
        delete cleanOps['dateTo'];
        delete cleanOps['excludedCheckId'];
        delete cleanOps['percentLinksInOperationTo'];
        delete cleanOps['percentLinksInOperationFrom'];
        delete cleanOps['hasMoreAvailable'];
        delete cleanOps['excludedDatasetId'];

        const queryParamMap = this.route.snapshot.queryParamMap;

        this.hasMoreAvailable.set(!!pagination['hasMoreAvailable']);

        if (queryParamMap.has('percentLinksInOperationFrom')) {
          const rawPercent = queryParamMap.get('percentLinksInOperationFrom');
          this.form.controls.percentLinksInOperationFrom.setValue(
            rawPercent ? Number.parseInt(rawPercent, 10) : null,
            { emitEvent: false }
          );
        }

        const totalScore = list.reduce(
          (sum, obj) => sum + (obj.percentLinksInOperation ?? 0),
          0
        );
        const listAverageScore = list.length
          ? Math.floor(totalScore / (list.length * 20))
          : 0;

        const datasetChecks = this.api.groupChecksByDatasetId(list);

        this.modelClioInfo.set({
          filterOps: cleanOps,
          datasetChecks,
          list,
          listLength: list.length,
          listAverageScore
        });
      });
  }

  updatePageUrl(clearPagination = false): void {
    const currentParams = this.queryParamsSignal();
    const qp: Params = {
      ...this.getFilterParams(currentParams),
      ...this.getFormQueryParams(),
      limit: Number(currentParams['limit'] ?? 25),
      offset: clearPagination ? 0 : Number(currentParams['offset'] ?? 0)
    };

    this.navigateWithParams(qp);
  }

  private getFilterParams(sourceParams?: Params): Params {
    const qp: Params = {};
    const currentClioInfo = this.modelClioInfo();

    const activeParams = sourceParams || this.queryParamsSignal();

    if (currentClioInfo?.filterOps) {
      Object.keys(currentClioInfo.filterOps).forEach((filterName: string) => {
        const existingValues = activeParams[filterName];
        if (existingValues) {
          qp[filterName] = Array.isArray(existingValues)
            ? existingValues
            : [existingValues];
        }
      });
    }
    return qp;
  }

  private getFormQueryParams(): Params {
    const qp: Params = {};
    const values = this.form.value;

    if (values.dateFrom) qp['dateFrom'] = values.dateFrom;
    if (values.dateTo) qp['dateTo'] = values.dateTo;
    if (values.datasetId) qp['datasetId'] = values.datasetId;
    if (values.datasetName) qp['datasetName'] = values.datasetName;

    const percent = values.percentLinksInOperationFrom;
    if (percent !== null && percent !== undefined && String(percent) !== '') {
      qp['percentLinksInOperationFrom'] = percent;
    }

    return qp;
  }

  onFilterCheckboxToggle(filterName: string, option: string): void {
    const safeName = toInputSafeName(option);
    const currentParams = { ...this.queryParamsSignal() };
    const currentValuesRaw = currentParams[filterName] || [];

    let currentValues = Array.isArray(currentValuesRaw)
      ? [...currentValuesRaw]
      : [currentValuesRaw];

    if (currentValues.includes(safeName)) {
      currentValues = currentValues.filter((val) => val !== safeName);
    } else {
      currentValues.push(safeName);
    }

    if (currentValues.length > 0) {
      currentParams[filterName] = currentValues;
    } else {
      delete currentParams[filterName];
    }

    // Reset pagination cleanly via local object replacement mapping
    const finalParams = {
      ...currentParams,
      offset: 0
    };

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: finalParams,
      queryParamsHandling: ''
    });
  }
}
