import { Directive, ElementRef, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ClickService } from '../_services/click.service';

@Directive({
  selector: '[libClickAware]',
  exportAs: 'clickInfo'
})
export class ClickAwareDirective {
  readonly ignoreClasses = input<Array<string>>([]);
  readonly clickAwareIgnoreWhen = input<boolean>(false);
  readonly clickOutside = output<void>();

  isClickedInside = false;

  private readonly clickService = inject(ClickService);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  constructor() {
    this.clickService.documentClickedTarget
      .pipe(takeUntilDestroyed())
      .subscribe((target: HTMLElement) => {
        this.documentClickListener(this.elementRef.nativeElement, target);
      });
  }

  documentClickListener(
    nativeElement: HTMLElement,
    clickTarget: HTMLElement
  ): void {
    if (this.clickAwareIgnoreWhen()) {
      return;
    }

    const ignored = this.ignoreClasses();
    if (
      ignored.length > 0 &&
      ignored.some((cls) => clickTarget?.closest?.(`.${cls}`))
    ) {
      return;
    }

    this.isClickedInside = nativeElement.contains(clickTarget);
    if (!this.isClickedInside) {
      this.clickOutside.emit();
    }
  }
}
