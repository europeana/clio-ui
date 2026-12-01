import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ListingComponent } from '.';
import { MockAPIService, MockAPIServiceErrors } from '../_mocked';
import { ClioCheck, ClioInfo } from '../_models';
import { APIService } from '../_services';

describe('ListingComponent', () => {
  let component: ListingComponent;
  let fixture: ComponentFixture<ListingComponent>;

  const clioInfo = {
    filterOps: {},
    list: [
      {
        id: 1,
        datasetId: '1'
      },
      {
        id: 2,
        datasetId: '2'
      }
    ] as unknown as Array<ClioCheck>,
    datasetChecks: {
      '1': {
        list: [
          {
            id: 1,
            date: '',
            datasetId: '1',
            datasetName: '1',
            dataProvider: '',
            provider: '',
            percentLinksInOperation: 0
          }
        ],
        opened: false,
        percentLinksInOperation: 0
      },
      '2': {
        list: [
          {
            id: 2,
            date: '',
            datasetId: '2',
            datasetName: '2',
            dataProvider: '',
            provider: '',
            percentLinksInOperation: 0
          }
        ],
        opened: false,
        percentLinksInOperation: 0
      }
    },
    listLength: 2,
    listAverageScore: 0,
    titleMarkup: []
  } as ClioInfo;

  let api: APIService;

  const configureTestbed = (errorMode = false): void => {
    TestBed.configureTestingModule({
      imports: [ListingComponent],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        {
          provide: APIService,
          useClass: errorMode ? MockAPIServiceErrors : MockAPIService
        }
      ]
    }).compileComponents();
    api = TestBed.inject(APIService);
  };

  const b4Each = (errorMode = false): void => {
    jest.clearAllMocks();
    configureTestbed(errorMode);
    fixture = TestBed.createComponent(ListingComponent);
    component = fixture.componentInstance;

    TestBed.runInInjectionContext(() => {
      fixture.componentRef.setInput('clioInfo', structuredClone(clioInfo));
    });
    fixture.detectChanges();
  };

  describe('Normal Operations', () => {
    beforeEach(b4Each);

    it('should create', () => {
      expect(component).toBeTruthy();
    });

    it('should get the clio class', () => {
      expect(component.getClioClass(100)).toEqual('clio-state-4');
      expect(component.getClioClass(99)).toEqual('clio-state-4');
      expect(component.getClioClass(80)).toEqual('clio-state-4');
      expect(component.getClioClass(79)).toEqual('clio-state-3');
      expect(component.getClioClass(59)).toEqual('clio-state-2');
      expect(component.getClioClass(39)).toEqual('clio-state-1');
      expect(component.getClioClass(19)).toEqual('clio-state-0');
    });

    it('should handle clicks outside', () => {
      component.openedGroupIds.set(new Set(['1', '2']));
      component.clickOutside();
      expect(component.openedGroupIds().size).toBe(0);
    });

    it('should cancel the graph mode', () => {
      component.graphMode.set(true);
      component.cancelGraphMode();
      expect(component.graphMode()).toBeFalsy();
    });

    it('should toggle the graph mode', () => {
      expect(component.graphMode()).toBeFalsy();
      component.toggleGraphMode();
      expect(component.graphMode()).toBeTruthy();
      component.toggleGraphMode();
      expect(component.graphMode()).toBeFalsy();
    });

    it('should toggle group open status and handle fetch, cache, and empty paths', () => {
      const group1 = component.clioInfo().datasetChecks['1'];
      const group2 = component.clioInfo().datasetChecks['2'];
      group1.list[0].datasetSize = 3;

      const getSpy = jest
        .spyOn(api, 'getDatasetRuns')
        .mockReturnValueOnce(
          of([
            { ...group1.list[0], id: 1001, datasetSize: undefined },
            { ...group1.list[0], id: 1002, datasetSize: 5 }
          ])
        )
        .mockReturnValueOnce(of([]));

      // 1. Open & fetch sub-runs (inherits missing datasetSize, keeps explicit ones)
      component.toggleGroupOpenStatus('1', group1);
      expect(component.openedGroupIds().has('1')).toBe(true);

      const fetched1 = component.fetchedRunsByDatasetId()['1'];
      expect(fetched1).toHaveLength(2);
      expect(fetched1?.[0].datasetSize).toBe(3);
      expect(fetched1?.[1].datasetSize).toBe(5);

      // 2. Close & reopen already-loaded group (skips API call)
      component.toggleGroupOpenStatus('1', group1);
      expect(component.openedGroupIds().has('1')).toBe(false);
      component.toggleGroupOpenStatus('1', group1);
      expect(component.openedGroupIds().has('1')).toBe(true);
      expect(getSpy).toHaveBeenCalledTimes(1);

      // 3. Empty API result keeps original 1-item list
      component.toggleGroupOpenStatus('2', group2);
      expect(component.fetchedRunsByDatasetId()['2']).toHaveLength(1);
    });
  });

  describe('Error Handling', () => {
    beforeEach(() => {
      b4Each(true);
    });

    it('should log an error when fetching sub-runs fails', async () => {
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      const group1 = component.clioInfo().datasetChecks['1'];
      component.toggleGroupOpenStatus('1', group1);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(consoleSpy).toHaveBeenCalledWith(
        'Failed to resolve sub-runs for dataset: 1',
        expect.any(Error)
      );
      consoleSpy.mockRestore();
    });
  });
});
