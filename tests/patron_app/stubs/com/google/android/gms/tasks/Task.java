package com.google.android.gms.tasks;
/** Derleme stub'ı (play-services-tasks). */
public abstract class Task<TResult> {
    public abstract Task<TResult> addOnSuccessListener(OnSuccessListener<? super TResult> listener);
    public abstract Task<TResult> addOnFailureListener(OnFailureListener listener);
}
