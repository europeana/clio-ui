import { Component, output, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ControlValueAccessor,
  FormControl,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule
} from '@angular/forms';

@Component({
  selector: 'app-slider',
  templateUrl: './slider.component.html',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: SliderComponent,
      multi: true
    }
  ],
  imports: [NgClass, ReactiveFormsModule]
})
export class SliderComponent implements ControlValueAccessor {
  public valueChange = output<number | null>();
  public internalControl = new FormControl<number | null>(null);
  public sliderValue = signal<number | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  private onChangeCallback: (value: number | null) => void = () => {};

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  public onTouchedCallback: () => void = () => {};

  constructor() {
    this.internalControl.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((val) => {
        const numValue = val !== null && val !== undefined ? Number(val) : null;

        this.sliderValue.set(numValue);
        this.onChangeCallback(numValue);
        this.valueChange.emit(numValue);
      });
  }

  public writeValue(value: number | null | string): void {
    const numValue =
      value !== null && value !== undefined && value !== ''
        ? Number(value)
        : null;

    this.internalControl.setValue(numValue, { emitEvent: false });
    this.sliderValue.set(numValue);
  }

  public registerOnChange(fn: (value: number | null) => void): void {
    this.onChangeCallback = fn;
  }

  public registerOnTouched(fn: () => void): void {
    this.onTouchedCallback = fn;
  }
}
