@extends('pdf.layout')
@section('body')
@include('pdf.items')
@endsection
@section('signatures')
<section>
    <span>Dibuat oleh: {{ $doc->creator_name ?? '-' }}</span>
    <span>Disetujui oleh: {{ $doc->approver_name ?? '-' }}</span>
</section>
@endsection
