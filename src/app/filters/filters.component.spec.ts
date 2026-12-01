import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ActivatedRoute, ParamMap, Params, Router } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BehaviorSubject, of } from 'rxjs';

import { APIService } from '../_services';
import { MockAPIService, MockAPIServiceErrors } from '../_mocked';
import { ClioCheck, ClioInfo } from '../_models';

import { FiltersComponent } from './filters.component';

describe('FiltersComponent', () => {
  let component: FiltersComponent;
  let fixture: ComponentFixture<FiltersComponent>;
  let router: Router;
  let queryParams$: BehaviorSubject<Params>;
  let api: APIService;

  const createMockParamMap = (params: Record<string, string>): ParamMap => ({
    has: (key: string) => key in params,
    get: (key: string) => params[key] || null,
    getAll: (key: string) => (params[key] ? [params[key]] : []),
    keys: Object.keys(params)
  });

  const configureTestbed = (errorMode = false): void => {
    queryParams$ = new BehaviorSubject<Params>({});

    TestBed.configureTestingModule({
      imports: [FiltersComponent],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams: queryParams$,
            snapshot: {
              queryParamMap: createMockParamMap({
                percentLinksInOperationFrom: '40'
              })
            }
          }
        },
        {
          provide: APIService,
          useClass: errorMode ? MockAPIServiceErrors : MockAPIService
        },
        {
          provide: Router,
          useValue: {
            navigate: jest.fn().mockResolvedValue(true)
          }
        }
      ]
    }).compileComponents();
    router = TestBed.inject(Router);
    api = TestBed.inject(APIService);
  };

  describe('Normal Operations', () => {
    beforeEach(() => {
      configureTestbed(false);
      fixture = TestBed.createComponent(FiltersComponent);
      component = fixture.componentInstance;
    });

    it('should create', () => {
      fixture.detectChanges();
      expect(component).toBeTruthy();
    });

    it('should initialise', async () => {
      jest.spyOn(component, 'loadData').mockImplementation(() => undefined);
      component.ngOnInit();
      queryParams$.next({
        percentLinksInOperationFrom: ['85'],
        limit: 50,
        offset: NaN,
        datasetId: '999, 888',
        dateFrom: undefined,
        dateTo: ['2026-12-31']
      });

      await new Promise((resolve) => setTimeout(resolve, 0));

      fixture.detectChanges();
      expect(component.loadData).toHaveBeenCalled();
    });

    it('should cover the server request mapping data translation fallback branches', () => {
      fixture.detectChanges();

      component.form.patchValue({
        percentLinksInOperationFrom: null,
        datasetId: '',
        dateFrom: null,
        dateTo: null
      });

      const req = component.getDataServerDataRequest();
      expect(req.filters.percentLinksInOperationFrom).toBe(0);
      expect(req.filters.offset).toBe(0);
      expect(req.filters.limit).toBe(25);
    });

    it('should parse explicit criteria values inside getDataServerDataRequest safely', () => {
      component.form.patchValue({
        datasetId: '71, 72',
        datasetName: 'ArchiveExpress',
        percentLinksInOperationFrom: 40
      });

      const requestPayload = component.getDataServerDataRequest();

      expect(requestPayload.filters['datasetId']).toEqual(['71', '72']);
      expect(requestPayload.filters['datasetName']).toEqual(['ArchiveExpress']);
    });

    it('should updatePageUrl', () => {
      fixture.detectChanges();
      jest.spyOn(router, 'navigate').mockResolvedValue(true);

      component.form.patchValue({
        dateFrom: '2026-07-20',
        dateTo: '2026-07-21',
        datasetId: '321',
        datasetName: 'TargetDataset',
        percentLinksInOperationFrom: 0
      });

      component.updatePageUrl(false);
      expect(router.navigate).toHaveBeenCalled();
    });

    it('should updatePageUrl with clearPagination reset path verified', () => {
      fixture.detectChanges();
      jest.spyOn(router, 'navigate').mockResolvedValue(true);
      queryParams$.next({ offset: 50, limit: 25 });

      component.updatePageUrl(true);

      expect(router.navigate).toHaveBeenCalledWith([], {
        relativeTo: expect.anything(),
        queryParams: expect.objectContaining({ offset: 0, limit: 25 })
      });
    });

    it('should decrement offset by the limit value', () => {
      const navigateSpy = jest.spyOn(router, 'navigate');
      fixture.detectChanges();

      queryParams$.next({ offset: 0, limit: 25 });
      component.dropPage();
      expect(navigateSpy).toHaveBeenLastCalledWith([], {
        relativeTo: expect.anything(),
        queryParams: expect.objectContaining({ offset: 0, limit: 25 })
      });

      queryParams$.next({ offset: 50, limit: 25 });
      component.dropPage();
      expect(navigateSpy).toHaveBeenLastCalledWith([], {
        relativeTo: expect.anything(),
        queryParams: expect.objectContaining({ offset: 25, limit: 25 })
      });
    });

    it('should increment offset by the limit value', () => {
      const navigateSpy = jest.spyOn(router, 'navigate');
      fixture.detectChanges();

      queryParams$.next({ offset: 0, limit: 25 });
      component.bumpPage();
      expect(navigateSpy).toHaveBeenLastCalledWith([], {
        relativeTo: expect.anything(),
        queryParams: expect.objectContaining({ offset: 25, limit: 25 })
      });
    });

    it('should update the page location', () => {
      fixture.detectChanges();
      component.updatePageUrl();
      expect(router.navigate).toHaveBeenCalled();
    });

    it('should react to the page params (datasetName)', async () => {
      jest.spyOn(component, 'loadData').mockImplementation(() => undefined);
      component.ngOnInit();

      queryParams$.next({ datasetName: 'my_dataset' });

      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();

      expect(component.loadData).toHaveBeenCalled();
    });

    it('should react to the page params (datasetId)', async () => {
      jest.spyOn(component, 'loadData').mockImplementation(() => undefined);
      component.ngOnInit();

      queryParams$.next({ datasetId: '1' });

      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();

      expect(component.loadData).toHaveBeenCalled();
    });

    it('should preserve single and array filter query params when updating page URL', () => {
      fixture.detectChanges();
      const navigateSpy = jest.spyOn(router, 'navigate');

      component.modelClioInfo.update((info) => ({
        ...info,
        filterOps: {
          provider: ['AthenaPlus', 'CultureGrid'],
          dataProvider: ['Europeana']
        }
      }));

      // Single string value -> wrapped in array; array value -> preserved as-is
      queryParams$.next({
        provider: ['AthenaPlus', 'CultureGrid'],
        dataProvider: 'Europeana'
      });

      component.updatePageUrl();

      expect(navigateSpy).toHaveBeenCalledWith([], {
        relativeTo: expect.anything(),
        queryParams: expect.objectContaining({
          provider: ['AthenaPlus', 'CultureGrid'],
          dataProvider: ['Europeana']
        })
      });
    });

    it('should determine if a checkbox is checked based on routing query parameters', () => {
      component.modelClioInfo.update((info) => ({
        ...info,
        filterOps: {
          ...info.filterOps,
          provider: ['AthenaPlus', 'CultureGrid', 'Bulgariana']
        }
      }));

      queryParams$.next({ provider: 'AthenaPlus' });
      expect(component.checkedOptions()['provider']?.has('AthenaPlus')).toBe(
        true
      );
      expect(component.checkedOptions()['provider']?.has('CultureGrid')).toBe(
        false
      );

      queryParams$.next({ provider: ['AthenaPlus', 'CultureGrid'] });
      expect(component.checkedOptions()['provider']?.has('CultureGrid')).toBe(
        true
      );
      expect(component.checkedOptions()['provider']?.has('AthenaPlus')).toBe(
        true
      );
      expect(component.checkedOptions()['provider']?.has('Bulgariana')).toBe(
        false
      );

      queryParams$.next({});
      expect(component.checkedOptions()['provider']?.has('AthenaPlus')).toBe(
        false
      );
    });

    it('should generate the title markup and trigger interactive filter removals', () => {
      fixture.detectChanges();

      queryParams$.next({});
      let markup = component.titleMarkup();
      expect(markup[0].label).toBe('All checks');

      queryParams$.next({
        provider: ['A', 'B'],
        dataProvider: ['C', 'D'],
        datasetId: ['101'],
        datasetName: ['MyDataset'],
        dateFrom: ['Dec 12th'],
        dateTo: ['June 10th'],
        percentLinksInOperationFrom: ['60']
      });

      markup = component.titleMarkup();

      expect(markup.map((m) => m.label).join(' ')).toEqual(
        'provider A or B and dataProvider C or D and Dataset Id (101) ' +
          'and Dataset Name "MyDataset" from Dec 12th until June 10th ' +
          'and Percent In Operation >= 60%'
      );

      const navigateSpy = jest.spyOn(router, 'navigate');

      markup.forEach((m) => m.fn?.());

      expect(navigateSpy).toHaveBeenCalledTimes(9);
      expect(navigateSpy).toHaveBeenLastCalledWith([], {
        relativeTo: expect.anything(),
        queryParams: expect.objectContaining({ offset: 0 })
      });
    });

    it('should evaluate title markup parsing edge cases for all individual fields', () => {
      fixture.detectChanges();

      queryParams$.next({ dateFrom: ['2026-01-01'] });
      let markup = component.titleMarkup();
      expect(markup.some((m) => m.label?.includes('from'))).toBe(true);

      queryParams$.next({ dateTo: ['2026-01-02'] });
      markup = component.titleMarkup();
      expect(markup.some((m) => m.label?.includes('until'))).toBe(true);

      queryParams$.next({ datasetId: ['XYZ'] });
      markup = component.titleMarkup();
      expect(markup.some((m) => m.label?.includes('Dataset Id'))).toBe(true);

      queryParams$.next({ percentLinksInOperationFrom: ['50'] });
      markup = component.titleMarkup();
      expect(
        markup.some((m) => m.label?.includes('Percent In Operation'))
      ).toBe(true);
    });

    it('should handle all toggle combinations onFilterCheckboxToggle including removals and property deletion', () => {
      queryParams$.next({});

      component.onFilterCheckboxToggle('provider', 'Z');

      expect(router.navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({
          queryParams: expect.objectContaining({
            provider: ['Z'],
            offset: 0
          })
        })
      );

      queryParams$.next({ provider: ['Z'] });

      component.onFilterCheckboxToggle('provider', 'Z');

      expect(router.navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({
          queryParams: expect.objectContaining({
            offset: 0
          })
        })
      );

      const lastCallArgs = (router.navigate as jest.Mock).mock.calls;
      const lastQueryParams =
        lastCallArgs[lastCallArgs.length - 1][1].queryParams;
      expect(lastQueryParams.provider).toBeUndefined();
    });

    it('should update the target optionFilters dictionary property when search text is typed', () => {
      const mockEvent = {
        target: { value: 'Athena' }
      } as unknown as Event;
      component.updateOptionFilter('provider', mockEvent);
      expect(component.optionFilters()['provider']).toBe('Athena');
    });

    it('should reactively filter list options based on user text search updates', () => {
      component.modelClioInfo.set({
        filterOps: { provider: ['Netherlands', 'Belgium', 'Germany'] }
      } as unknown as ClioInfo);

      component.optionFilters.set({ provider: 'lands', dataProvider: '' });
      fixture.detectChanges();

      const output = component.sortedFilterOptions();
      expect(output['provider']).toEqual(['Netherlands']);
    });

    it('should guarantee that checked options float seamlessly to the top of the computed array output', () => {
      component.modelClioInfo.set({
        filterOps: { provider: ['Netherlands', 'Belgium', 'Germany'] }
      } as unknown as ClioInfo);

      queryParams$.next({ provider: 'Germany' });
      fixture.detectChanges();

      const output = component.sortedFilterOptions();
      expect(output['provider'][0]).toBe('Germany');
    });

    it('should clamp listAverageScore to 4 when average score is 100%', () => {
      jest.spyOn(api, 'getFilteredClioChecks').mockReturnValue(
        of({
          results: [
            { id: 1, datasetId: '1', percentLinksInOperation: 100 },
            { id: 2, datasetId: '2', percentLinksInOperation: 100 }
          ] as ClioCheck[],
          filterOptions: {},
          pagination: { hasMoreAvailable: false, limit: 25, offset: 0 }
        })
      );
      fixture.detectChanges();
      component.loadData();
      expect(component.modelClioInfo().listAverageScore).toBe(4);
    });
  });

  describe('Errors', () => {
    beforeEach(() => {
      configureTestbed(true);
      fixture = TestBed.createComponent(FiltersComponent);
      component = fixture.componentInstance;
    });

    it('should handle load errors gracefully', async () => {
      fixture.detectChanges();
      expect(component.error()).toBeFalsy();
      component.loadData();
      await new Promise((resolve) => setTimeout(resolve, 1));
      fixture.detectChanges();
      expect(component.error()).toBeTruthy();
    });
  });
});
