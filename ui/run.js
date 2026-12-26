window.RUSTFORGE_RUN = {
 "target": "poly_eval_hotloop",
 "model": "claude-code/sonnet",
 "recorded": "2026-12-25",
 "python": "def poly_eval(x):\n    out = np.empty_like(x)\n    for i in range(x.shape[0]):\n        xi = x[i]\n        # fixed degree-5 polynomial, written out explicitly (pure multiply/add):\n        out[i] = ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n    return out\n",
 "perRound": 6,
 "plannedRounds": 4,
 "margin": 1.1,
 "seed": {
  "speedup": 285.23692122170576,
  "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = view.iter().map(|&xi| {\n        ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n    }).collect();\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}\n",
  "isBuilt": true
 },
 "rounds": [
  {
   "champion": 546.8458270942624,
   "attempts": [
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 495.0904724664311,
     "gain": null,
     "bySize": {
      "100": 144.03664376905166,
      "10000": 1032.2114077604303,
      "1000000": 816.2290713128195
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    // Contiguous inputs go through a plain slice iterator, which LLVM can auto-vectorize.\n    // Strided or reversed views fall back to the ndarray iterator.\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 403.69450725486627,
     "gain": null,
     "bySize": {
      "100": 159.40629619052254,
      "10000": 1021.1403641175987,
      "1000000": 404.17328714482414
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    // Contiguous input: iterate a plain slice so LLVM can auto-vectorize the loop.\n    // Strided input: fall back to the ndarray iterator.\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 508.78076444625475,
     "gain": null,
     "bySize": {
      "100": 143.5731633282799,
      "10000": 1029.4991860959417,
      "1000000": 891.0309174779974
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Contiguous input: a plain slice loop that LLVM can auto-vectorize.\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        // Strided or reversed input: generic ndarray iteration.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Raced, but another port was faster still",
     "speedup": 536.2707825943172,
     "gain": 1.5884380007683312,
     "bySize": {
      "100": 139.56863791057853,
      "10000": 1019.3801424789276,
      "1000000": 1083.9977955237425
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    // A contiguous slice gives LLVM a plain unit-stride loop that it can auto-vectorize.\n    // Strided or reversed views fall back to the ndarray iterator.\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 517.9731965106841,
     "gain": null,
     "bySize": {
      "100": 133.12053618831828,
      "10000": 1032.695654203027,
      "1000000": 1010.8912867239409
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    // Contiguous input: iterate a plain slice so LLVM can auto-vectorize the loop.\n    // Strided or reversed input: fall back to the ndarray iterator.\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "crowned",
     "reason": "Fastest in the head-to-head race",
     "speedup": 531.2629116157783,
     "gain": 1.9171635451401337,
     "bySize": {
      "100": 143.0622702593142,
      "10000": 1013.5314154417001,
      "1000000": 1034.1086410413568
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Contiguous input: a plain slice iterator lets LLVM auto-vectorize with SIMD.\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    }
   ]
  },
  {
   "champion": 546.8458270942624,
   "attempts": [
    {
     "outcome": "correct",
     "reason": "Raced, but under the 1.10\u00d7 needed",
     "speedup": 610.4800626693567,
     "gain": 1.0052366552742324,
     "bySize": {
      "100": 148.73016604829692,
      "10000": 1037.9520883461034,
      "1000000": 1473.7984164557301
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\nuse std::sync::OnceLock;\n\n/// Below this length, thread startup costs more than it is likely to save.\nconst PAR_MIN: usize = 200_000;\nconst MAX_THREADS: usize = 8;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nfn thread_count() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| {\n        std::thread::available_parallelism()\n            .map_or(1, |n| n.get())\n            .min(MAX_THREADS)\n    })\n}\n\nfn eval_parallel(s: &[f64], threads: usize) -> Vec<f64> {\n    let n = s.len();\n    let chunk = n.div_ceil(threads);\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    {\n        let dst = &mut out.spare_capacity_mut()[..n];\n        std::thread::scope(|scope| {\n            let mut parts = s.chunks(chunk).zip(dst.chunks_mut(chunk));\n            // The calling thread takes the first chunk itself.\n            let first = parts.next();\n            for (src, part) in parts {\n                scope.spawn(move || fill(src, part));\n            }\n            if let Some((src, part)) = first {\n                fill(src, part);\n            }\n        });\n    }\n    // SAFETY: the chunks cover all n elements, each was written by `fill`,\n    // and the scope joined every thread before this point.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) if s.len() >= PAR_MIN && thread_count() > 1 => eval_parallel(s, thread_count()),\n        // Contiguous input: a plain slice iterator lets LLVM auto-vectorize with SIMD.\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 363.1403254559014,
     "gain": null,
     "bySize": {
      "100": 145.75315163717664,
      "10000": 959.7857346181197,
      "1000000": 342.3191462806804
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n// Minimum elements per thread, so that spawn overhead stays small relative to the work.\nconst MIN_CHUNK: usize = 1 << 16;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn kernel(src: &[f64], dst: &mut [f64]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        *d = poly(xi);\n    }\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let threads = if n >= 2 * MIN_CHUNK {\n        std::thread::available_parallelism()\n            .map_or(1, |p| p.get())\n            .min(n / MIN_CHUNK)\n    } else {\n        1\n    };\n\n    if threads <= 1 {\n        return s.iter().map(|&xi| poly(xi)).collect();\n    }\n\n    let mut out = vec![0.0_f64; n];\n    let chunk = n.div_ceil(threads);\n    std::thread::scope(|scope| {\n        let mut pairs = s.chunks(chunk).zip(out.chunks_mut(chunk));\n        // The calling thread takes the first chunk itself.\n        let first = pairs.next();\n        for (src, dst) in pairs {\n            scope.spawn(move || kernel(src, dst));\n        }\n        if let Some((src, dst)) = first {\n            kernel(src, dst);\n        }\n    });\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Contiguous input: SIMD kernel, split across threads when large enough.\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 403.4395805455261,
     "gain": null,
     "bySize": {
      "100": 142.64008335122628,
      "10000": 1008.8934336888811,
      "1000000": 456.2980695711829
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n// Below this length, thread startup cost is likely to outweigh the gain.\nconst PAR_THRESHOLD: usize = 200_000;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn kernel(src: &[f64], dst: &mut [f64]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        *d = poly(xi);\n    }\n}\n\nfn parallel(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let threads = std::thread::available_parallelism()\n        .map(|p| p.get())\n        .unwrap_or(1)\n        .min(8);\n    let chunk = n.div_ceil(threads);\n    let mut out = vec![0.0_f64; n];\n\n    std::thread::scope(|scope| {\n        let mut pairs = s.chunks(chunk).zip(out.chunks_mut(chunk));\n        // The calling thread handles the first chunk itself.\n        let first = pairs.next();\n        for (src, dst) in pairs {\n            scope.spawn(move || kernel(src, dst));\n        }\n        if let Some((src, dst)) = first {\n            kernel(src, dst);\n        }\n    });\n\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Large contiguous input: split the elementwise work across threads.\n        Some(s) if s.len() >= PAR_THRESHOLD => parallel(s),\n        // Small contiguous input: serial, auto-vectorized.\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Raced, but under the 1.10\u00d7 needed",
     "speedup": 498.015899934159,
     "gain": 0.8541763145858218,
     "bySize": {
      "100": 153.35709098746355,
      "10000": 1005.3261132774002,
      "1000000": 801.1591556832672
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::sync::OnceLock;\n\n/// Below this length, thread startup costs outweigh the gain from parallelism.\nconst PAR_THRESHOLD: usize = 1 << 18;\nconst MAX_THREADS: usize = 8;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\nfn num_threads() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| {\n        std::thread::available_parallelism()\n            .map_or(1, |n| n.get())\n            .min(MAX_THREADS)\n    })\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [f64]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        *d = poly(xi);\n    }\n}\n\nfn par_eval(src: &[f64], threads: usize) -> Vec<f64> {\n    let mut out = vec![0.0_f64; src.len()];\n    let chunk = src.len().div_ceil(threads);\n    std::thread::scope(|scope| {\n        let mut pairs = src.chunks(chunk).zip(out.chunks_mut(chunk));\n        // The calling thread handles the first chunk itself.\n        let first = pairs.next();\n        for (s, d) in pairs {\n            scope.spawn(move || fill(s, d));\n        }\n        if let Some((s, d)) = first {\n            fill(s, d);\n        }\n    });\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Large contiguous input: split the elementwise work across threads.\n        Some(s) if s.len() >= PAR_THRESHOLD && num_threads() > 1 => par_eval(s, num_threads()),\n        // Small contiguous input: serial, auto-vectorized loop.\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 492.2862835675773,
     "gain": null,
     "bySize": {
      "100": 140.98488193383417,
      "10000": 1051.238832641124,
      "1000000": 804.9692039406715
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\n\n// Below this length, thread startup costs more than it saves.\nconst PAR_THRESHOLD: usize = 200_000;\nconst MAX_THREADS: usize = 8;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let threads = if n < PAR_THRESHOLD {\n        1\n    } else {\n        std::thread::available_parallelism()\n            .map_or(1, |p| p.get())\n            .min(MAX_THREADS)\n    };\n    if threads == 1 {\n        return s.iter().map(|&xi| poly(xi)).collect();\n    }\n\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let chunk = n.div_ceil(threads);\n    {\n        let dst = &mut out.spare_capacity_mut()[..n];\n        std::thread::scope(|scope| {\n            let mut parts = s.chunks(chunk).zip(dst.chunks_mut(chunk));\n            // The calling thread takes the first chunk itself.\n            let first = parts.next();\n            for (src, part) in parts {\n                scope.spawn(move || fill(src, part));\n            }\n            if let Some((src, part)) = first {\n                fill(src, part);\n            }\n        });\n    }\n    // SAFETY: the chunks cover all n elements, and the scope has joined every thread.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Contiguous input: SIMD-friendly loop, split across threads when large.\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 410.5544619240642,
     "gain": null,
     "bySize": {
      "100": 151.15304492234446,
      "10000": 869.81944044931,
      "1000000": 526.3399308216447
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n/// Below this length, thread startup is likely to cost more than it saves.\nconst PAR_THRESHOLD: usize = 1 << 18;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [f64]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        *d = poly(xi);\n    }\n}\n\nfn eval_parallel(s: &[f64]) -> Vec<f64> {\n    let threads = std::thread::available_parallelism()\n        .map(|n| n.get())\n        .unwrap_or(1)\n        .min(8);\n    let chunk = s.len().div_ceil(threads);\n    let mut out = vec![0.0_f64; s.len()];\n\n    std::thread::scope(|scope| {\n        let mut pairs = s.chunks(chunk).zip(out.chunks_mut(chunk));\n        // The calling thread handles the first chunk itself.\n        let first = pairs.next();\n        for (src, dst) in pairs {\n            scope.spawn(move || fill(src, dst));\n        }\n        if let Some((src, dst)) = first {\n            fill(src, dst);\n        }\n    });\n\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Large contiguous input: split across threads.\n        Some(s) if s.len() >= PAR_THRESHOLD => eval_parallel(s),\n        // Small contiguous input: serial, auto-vectorizable.\n        Some(s) => s.iter().map(|&xi| poly(xi)).collect(),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    }
   ]
  },
  {
   "champion": 646.9942613408738,
   "attempts": [
    {
     "outcome": "correct",
     "reason": "Raced, but another port was faster still",
     "speedup": 619.0227609102244,
     "gain": 1.168163769523652,
     "bySize": {
      "100": 145.63066833425884,
      "10000": 1027.1064383327287,
      "1000000": 1585.8114878776726
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\nuse std::sync::OnceLock;\n\n// Minimum elements per thread, so that spawn overhead stays small relative to the work.\nconst MIN_CHUNK: usize = 1 << 16;\nconst MAX_THREADS: usize = 8;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nfn threads() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| {\n        std::thread::available_parallelism()\n            .map_or(1, |n| n.get())\n            .min(MAX_THREADS)\n    })\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let t = (n / MIN_CHUNK).min(threads());\n    // Small inputs: stay on the calling thread.\n    if t <= 1 {\n        return s.iter().map(|&xi| poly(xi)).collect();\n    }\n\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let chunk = n.div_ceil(t);\n    {\n        let dst = &mut out.spare_capacity_mut()[..n];\n        std::thread::scope(|scope| {\n            let mut pairs = s.chunks(chunk).zip(dst.chunks_mut(chunk));\n            let first = pairs.next();\n            for (src, d) in pairs {\n                scope.spawn(move || fill(src, d));\n            }\n            // The calling thread does one chunk itself.\n            if let Some((src, d)) = first {\n                fill(src, d);\n            }\n        });\n    }\n    // SAFETY: the chunks cover all n elements, and scope has joined every thread.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Contiguous input: SIMD-friendly loop, split across threads when large.\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 451.1943170246841,
     "gain": null,
     "bySize": {
      "100": 155.07071973691134,
      "10000": 970.984006907073,
      "1000000": 610.0268959576285
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::sync::OnceLock;\n\n// Below this many elements per thread, spawn overhead outweighs the gain.\nconst MIN_CHUNK: usize = 1 << 17;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn kernel(src: &[f64], dst: &mut [f64]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        *d = poly(xi);\n    }\n}\n\nfn max_threads() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| std::thread::available_parallelism().map_or(1, |n| n.get()))\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => {\n            let n = s.len();\n            let threads = (n / MIN_CHUNK).min(max_threads());\n            if threads <= 1 {\n                s.iter().map(|&xi| poly(xi)).collect()\n            } else {\n                // Zeroed pages are mapped lazily, so page faults are also split across threads.\n                let mut out = vec![0.0_f64; n];\n                let chunk = n.div_ceil(threads);\n                std::thread::scope(|scope| {\n                    let mut pairs = s.chunks(chunk).zip(out.chunks_mut(chunk));\n                    let first = pairs.next();\n                    for (src, dst) in pairs {\n                        scope.spawn(move || kernel(src, dst));\n                    }\n                    // The calling thread does its share instead of idling.\n                    if let Some((src, dst)) = first {\n                        kernel(src, dst);\n                    }\n                });\n                out\n            }\n        }\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 477.4472209202183,
     "gain": null,
     "bySize": {
      "100": 148.78777377483667,
      "10000": 1031.586374181384,
      "1000000": 709.09311168923
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\n\n// Below this length, thread startup costs more than it saves.\nconst PAR_THRESHOLD: usize = 1 << 18;\nconst MAX_THREADS: usize = 8;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    if n < PAR_THRESHOLD {\n        return s.iter().map(|&xi| poly(xi)).collect();\n    }\n\n    let threads = std::thread::available_parallelism()\n        .map_or(1, |p| p.get())\n        .min(MAX_THREADS);\n    let chunk = n.div_ceil(threads);\n\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let dst = &mut out.spare_capacity_mut()[..n];\n\n    std::thread::scope(|scope| {\n        let mut pairs = s.chunks(chunk).zip(dst.chunks_mut(chunk));\n        // The calling thread handles the first chunk itself.\n        let first = pairs.next();\n        for (src, part) in pairs {\n            scope.spawn(move || fill(src, part));\n        }\n        if let Some((src, part)) = first {\n            fill(src, part);\n        }\n    });\n\n    // SAFETY: the chunks cover all n elements, and the scope has joined every\n    // thread, so each element has been initialized.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Contiguous input: SIMD-friendly loop, split across threads when large.\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 395.0230931499576,
     "gain": null,
     "bySize": {
      "100": 139.62547830499605,
      "10000": 900.8595972463471,
      "1000000": 490.0559567408718
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\n\n// Below this length, thread startup is likely to cost more than it saves.\nconst PAR_THRESHOLD: usize = 200_000;\nconst MAX_THREADS: usize = 8;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn kernel(src: &[f64], dst: &mut [f64]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        *d = poly(xi);\n    }\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let threads = if n < PAR_THRESHOLD {\n        1\n    } else {\n        std::thread::available_parallelism()\n            .map_or(1, |p| p.get())\n            .min(MAX_THREADS)\n    };\n\n    if threads == 1 {\n        return s.iter().map(|&xi| poly(xi)).collect();\n    }\n\n    let mut out = vec![0.0_f64; n];\n    let chunk = n.div_ceil(threads);\n    std::thread::scope(|scope| {\n        let mut pairs = s.chunks(chunk).zip(out.chunks_mut(chunk));\n        // The calling thread takes the first chunk, saving one spawn.\n        let first = pairs.next();\n        for (src, dst) in pairs {\n            scope.spawn(move || kernel(src, dst));\n        }\n        if let Some((src, dst)) = first {\n            kernel(src, dst);\n        }\n    });\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Contiguous input: SIMD kernel, split across threads when large.\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "crowned",
     "reason": "Fastest in the head-to-head race",
     "speedup": 583.5697199665719,
     "gain": 1.1831383349467313,
     "bySize": {
      "100": 140.8594990502288,
      "10000": 890.1777296149182,
      "1000000": 1584.9493330132736
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\nuse std::sync::OnceLock;\n\n// The single change: split large contiguous inputs across std scoped threads.\n// Per-element arithmetic is unchanged, so results are bit-identical to the serial loop.\n// Smallest chunk worth handing to its own thread; small inputs stay serial.\nconst MIN_CHUNK: usize = 1 << 17;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nfn num_threads() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| std::thread::available_parallelism().map_or(1, |n| n.get()))\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let dst = &mut out.spare_capacity_mut()[..n];\n    let threads = num_threads().min(n / MIN_CHUNK);\n\n    if threads <= 1 {\n        fill(s, dst);\n    } else {\n        let chunk = n.div_ceil(threads);\n        std::thread::scope(|scope| {\n            let mut parts = s.chunks(chunk).zip(dst.chunks_mut(chunk));\n            let first = parts.next();\n            for (src, d) in parts {\n                scope.spawn(move || fill(src, d));\n            }\n            // The calling thread processes one chunk itself.\n            if let Some((src, d)) = first {\n                fill(src, d);\n            }\n        });\n    }\n\n    // SAFETY: every one of the n slots was written by `fill`; the scope joins\n    // all threads before this point and propagates any panic.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 473.51842547836463,
     "gain": null,
     "bySize": {
      "100": 165.45334724656712,
      "10000": 921.5475209452601,
      "1000000": 696.3336067016315
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\n\n// Below this length, thread startup is likely to cost more than it saves.\n// This is an untuned estimate, so benchmark it on the target machine.\nconst PAR_THRESHOLD: usize = 200_000;\nconst MAX_THREADS: usize = 8;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let threads = if n < PAR_THRESHOLD {\n        1\n    } else {\n        std::thread::available_parallelism().map_or(1, |p| p.get().min(MAX_THREADS))\n    };\n\n    if threads == 1 {\n        return s.iter().map(|&xi| poly(xi)).collect();\n    }\n\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let dst = &mut out.spare_capacity_mut()[..n];\n    let chunk = n.div_ceil(threads);\n\n    std::thread::scope(|scope| {\n        let mut pairs = s.chunks(chunk).zip(dst.chunks_mut(chunk));\n        let first = pairs.next();\n        for (src, part) in pairs {\n            scope.spawn(move || fill(src, part));\n        }\n        // The calling thread handles one chunk itself.\n        if let Some((src, part)) = first {\n            fill(src, part);\n        }\n    });\n\n    // SAFETY: the chunks cover all n elements, and the scope has joined every\n    // thread (propagating any panic), so all n elements are initialized.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        // Contiguous input: SIMD-friendly loops, split across threads when large.\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    }
   ]
  },
  {
   "champion": 646.9942613408738,
   "attempts": [
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 629.4041861339675,
     "gain": null,
     "bySize": {
      "100": 181.20099311944392,
      "10000": 939.1954625736647,
      "1000000": 1465.11704800963
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\nuse std::sync::{Mutex, OnceLock};\n\n// The single change: threads pull small blocks from a shared queue instead of each\n// getting one fixed, equal share. Faster cores take more blocks, so slower cores\n// (or late-starting threads) no longer set the finish time.\n// Per-element arithmetic is unchanged, so results are bit-identical to the serial loop.\n\n// Minimum number of elements per thread; small inputs stay serial.\nconst MIN_CHUNK: usize = 1 << 17;\n// Unit of work taken from the queue.\nconst BLOCK: usize = 1 << 15;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nfn num_threads() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| std::thread::available_parallelism().map_or(1, |n| n.get()))\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let dst = &mut out.spare_capacity_mut()[..n];\n    let threads = num_threads().min(n / MIN_CHUNK);\n\n    if threads <= 1 {\n        fill(s, dst);\n    } else {\n        let queue = Mutex::new(s.chunks(BLOCK).zip(dst.chunks_mut(BLOCK)));\n        let run = || loop {\n            // The lock guard is released at the end of this statement, before filling.\n            let next = queue.lock().unwrap().next();\n            match next {\n                Some((src, d)) => fill(src, d),\n                None => break,\n            }\n        };\n        std::thread::scope(|scope| {\n            for _ in 1..threads {\n                scope.spawn(&run);\n            }\n            // The calling thread works through the queue too.\n            run();\n        });\n    }\n\n    // SAFETY: the queue covers all n slots and each block was written by `fill`;\n    // the scope joins all threads before this point and propagates any panic.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Raced, but under the 1.10\u00d7 needed",
     "speedup": 664.7105085972959,
     "gain": 0.9278854396538829,
     "bySize": {
      "100": 144.4516578906496,
      "10000": 1013.8181498143442,
      "1000000": 2005.4647905799695
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\nuse std::sync::{Mutex, OnceLock};\n\n// The single change: threads pull small blocks from a shared queue instead of\n// each owning one fixed, equal-sized chunk. Faster cores take more blocks, so\n// slower or preempted cores no longer hold up the whole call.\n// Per-element arithmetic is unchanged, so results are bit-identical to the serial loop.\n\n// Smallest amount of work worth adding a thread for; small inputs stay serial.\nconst MIN_CHUNK: usize = 1 << 17;\n// Unit of dynamic scheduling (256 KiB of input).\nconst BLOCK: usize = 1 << 15;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nfn num_threads() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| std::thread::available_parallelism().map_or(1, |n| n.get()))\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let dst = &mut out.spare_capacity_mut()[..n];\n    let threads = num_threads().min(n / MIN_CHUNK);\n\n    if threads <= 1 {\n        fill(s, dst);\n    } else {\n        let queue = Mutex::new(s.chunks(BLOCK).zip(dst.chunks_mut(BLOCK)));\n        let worker = || loop {\n            // The lock guard is dropped at the end of this statement,\n            // so the block is computed without holding the lock.\n            let job = queue.lock().unwrap().next();\n            match job {\n                Some((src, d)) => fill(src, d),\n                None => break,\n            }\n        };\n        std::thread::scope(|scope| {\n            for _ in 1..threads {\n                scope.spawn(worker);\n            }\n            // The calling thread works through the queue too.\n            worker();\n        });\n    }\n\n    // SAFETY: every one of the n slots was written by `fill`, since the queue is\n    // drained completely; the scope joins all threads before this point and\n    // propagates any panic.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 582.5566068996627,
     "gain": null,
     "bySize": {
      "100": 141.84671637011277,
      "10000": 1032.6454907461089,
      "1000000": 1349.7205384032022
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\nuse std::sync::OnceLock;\n\n// Smallest chunk worth handing to its own thread; small inputs stay serial.\nconst MIN_CHUNK: usize = 1 << 17;\n// Elements per unrolled block in the inner loop.\nconst BLOCK: usize = 32;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n// The single change: process fixed-size blocks so the compiler can keep more\n// independent SIMD Horner chains in flight. Per-element arithmetic is unchanged\n// (no FMA, no reordering). The speed gain is expected but has not been measured.\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    let mut s = src.chunks_exact(BLOCK);\n    let mut d = dst.chunks_exact_mut(BLOCK);\n\n    for (sb, db) in (&mut s).zip(&mut d) {\n        let sb: &[f64; BLOCK] = sb.try_into().unwrap();\n        let db: &mut [MaybeUninit<f64>; BLOCK] = db.try_into().unwrap();\n        for i in 0..BLOCK {\n            db[i].write(poly(sb[i]));\n        }\n    }\n\n    for (d, &xi) in d.into_remainder().iter_mut().zip(s.remainder()) {\n        d.write(poly(xi));\n    }\n}\n\nfn num_threads() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| std::thread::available_parallelism().map_or(1, |n| n.get()))\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let dst = &mut out.spare_capacity_mut()[..n];\n    let threads = num_threads().min(n / MIN_CHUNK);\n\n    if threads <= 1 {\n        fill(s, dst);\n    } else {\n        let chunk = n.div_ceil(threads);\n        std::thread::scope(|scope| {\n            let mut parts = s.chunks(chunk).zip(dst.chunks_mut(chunk));\n            let first = parts.next();\n            for (src, d) in parts {\n                scope.spawn(move || fill(src, d));\n            }\n            // The calling thread processes one chunk itself.\n            if let Some((src, d)) = first {\n                fill(src, d);\n            }\n        });\n    }\n\n    // SAFETY: every one of the n slots was written by `fill`; the scope joins\n    // all threads before this point and propagates any panic.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Raced, but under the 1.10\u00d7 needed",
     "speedup": 735.936590885638,
     "gain": 0.9220387709209017,
     "bySize": {
      "100": 141.928699887972,
      "10000": 988.2038322986631,
      "1000000": 2841.8714672959677
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\nuse std::sync::mpsc::{channel, Sender};\nuse std::sync::{Mutex, OnceLock};\n\n// The single change: reuse persistent worker threads instead of spawning new ones\n// on every call. Per-element arithmetic and chunking are unchanged.\n// Smallest chunk worth handing to its own thread; small inputs stay serial.\nconst MIN_CHUNK: usize = 1 << 17;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nstruct Job {\n    src: *const f64,\n    dst: *mut MaybeUninit<f64>,\n    len: usize,\n    done: Sender<()>,\n}\n\n// SAFETY: the pointers refer to disjoint output chunks and a read-only input,\n// both kept alive by the caller until the job has completed or been dropped.\nunsafe impl Send for Job {}\n\nimpl Job {\n    fn run(self) {\n        // SAFETY: see the `Send` impl above.\n        unsafe {\n            let src = std::slice::from_raw_parts(self.src, self.len);\n            let dst = std::slice::from_raw_parts_mut(self.dst, self.len);\n            fill(src, dst);\n        }\n        // The receiver outlives all jobs, so a send error cannot matter.\n        let _ = self.done.send(());\n    }\n}\n\nstruct Pool {\n    pid: u32,\n    workers: Vec<Sender<Job>>,\n}\n\nimpl Pool {\n    fn new() -> Self {\n        let n = std::thread::available_parallelism().map_or(1, |n| n.get());\n        let workers = (1..n)\n            .filter_map(|_| {\n                let (tx, rx) = channel::<Job>();\n                std::thread::Builder::new()\n                    .spawn(move || rx.into_iter().for_each(Job::run))\n                    .ok()\n                    .map(|_| tx)\n            })\n            .collect();\n        Pool {\n            pid: std::process::id(),\n            workers,\n        }\n    }\n}\n\nfn parallel_fill(s: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    static POOL: OnceLock<Mutex<Pool>> = OnceLock::new();\n    let mut pool = POOL\n        .get_or_init(|| Mutex::new(Pool::new()))\n        .lock()\n        .unwrap_or_else(|e| e.into_inner());\n    // Worker threads do not survive fork(): rebuild the pool in a child process.\n    if pool.pid != std::process::id() {\n        *pool = Pool::new();\n    }\n\n    let n = s.len();\n    let threads = (pool.workers.len() + 1).min(n / MIN_CHUNK).max(1);\n    let chunk = n.div_ceil(threads);\n    let (done_tx, done_rx) = channel();\n\n    let mut parts = s.chunks(chunk).zip(dst.chunks_mut(chunk));\n    let first = parts.next();\n    let mut pending = 0;\n    for ((src, d), worker) in parts.zip(&pool.workers) {\n        let job = Job {\n            src: src.as_ptr(),\n            dst: d.as_mut_ptr(),\n            len: src.len(),\n            done: done_tx.clone(),\n        };\n        pending += 1;\n        // If a worker is gone, do its chunk here.\n        if let Err(e) = worker.send(job) {\n            e.0.run();\n        }\n    }\n    drop(done_tx);\n\n    // The calling thread processes one chunk itself.\n    if let Some((src, d)) = first {\n        fill(src, d);\n    }\n    for _ in 0..pending {\n        // An error means every outstanding job was dropped, so no pointer is live.\n        done_rx.recv().expect(\"worker thread failed\");\n    }\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let dst = &mut out.spare_capacity_mut()[..n];\n\n    if n < 2 * MIN_CHUNK {\n        fill(s, dst);\n    } else {\n        parallel_fill(s, dst);\n    }\n\n    // SAFETY: every one of the n slots was written by `fill`; `parallel_fill`\n    // returns only after all jobs have reported completion.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 539.3205189916278,
     "gain": null,
     "bySize": {
      "100": 139.4012691639868,
      "10000": 938.6309676114287,
      "1000000": 1198.8896889300433
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\nuse std::sync::OnceLock;\n\n// Smallest chunk worth handing to its own thread; small inputs stay serial.\nconst MIN_CHUNK: usize = 1 << 17;\n\n// Elements per fixed-size block: gives the compiler several independent SIMD\n// Horner chains to interleave, hiding the latency of each dependent mul/add.\nconst BLOCK: usize = 32;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    assert_eq!(src.len(), dst.len());\n    let split = src.len() - src.len() % BLOCK;\n    let (src_main, src_tail) = src.split_at(split);\n    let (dst_main, dst_tail) = dst.split_at_mut(split);\n\n    for (d, s) in dst_main\n        .chunks_exact_mut(BLOCK)\n        .zip(src_main.chunks_exact(BLOCK))\n    {\n        // Fixed-size array views let the inner loop be fully unrolled.\n        let s: &[f64; BLOCK] = s.try_into().unwrap();\n        let d: &mut [MaybeUninit<f64>; BLOCK] = d.try_into().unwrap();\n        for i in 0..BLOCK {\n            d[i].write(poly(s[i]));\n        }\n    }\n\n    for (d, &xi) in dst_tail.iter_mut().zip(src_tail) {\n        d.write(poly(xi));\n    }\n}\n\nfn num_threads() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| std::thread::available_parallelism().map_or(1, |n| n.get()))\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let dst = &mut out.spare_capacity_mut()[..n];\n    let threads = num_threads().min(n / MIN_CHUNK);\n\n    if threads <= 1 {\n        fill(s, dst);\n    } else {\n        let chunk = n.div_ceil(threads);\n        std::thread::scope(|scope| {\n            let mut parts = s.chunks(chunk).zip(dst.chunks_mut(chunk));\n            let first = parts.next();\n            for (src, d) in parts {\n                scope.spawn(move || fill(src, d));\n            }\n            // The calling thread processes one chunk itself.\n            if let Some((src, d)) = first {\n                fill(src, d);\n            }\n        });\n    }\n\n    // SAFETY: every one of the n slots was written by `fill`; the scope joins\n    // all threads before this point and propagates any panic.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    },
    {
     "outcome": "correct",
     "reason": "Did not race: only the two fastest do",
     "speedup": 562.4541183233828,
     "gain": null,
     "bySize": {
      "100": 130.06959840201685,
      "10000": 991.6301422039504,
      "1000000": 1379.5447235109698
     },
     "code": "use numpy::{IntoPyArray, PyArray1, PyReadonlyArray1};\nuse pyo3::prelude::*;\nuse std::mem::MaybeUninit;\nuse std::sync::{Mutex, OnceLock};\n\n// The single change: dynamic scheduling. Threads pull small blocks from a shared\n// queue instead of each getting one fixed, equal-sized chunk, so a slow or late\n// core (e.g. an efficiency core) no longer holds up the whole call.\n// Per-element arithmetic is unchanged, so results are bit-identical to the serial loop.\n\n// Minimum elements per participating thread; small inputs stay serial.\nconst MIN_CHUNK: usize = 1 << 17;\n// Elements per queued block (128 KiB of input).\nconst BLOCK: usize = 1 << 14;\n\n#[inline(always)]\nfn poly(xi: f64) -> f64 {\n    ((((0.5 * xi - 1.2) * xi + 0.3) * xi + 2.0) * xi - 0.7) * xi + 1.1\n}\n\n#[inline]\nfn fill(src: &[f64], dst: &mut [MaybeUninit<f64>]) {\n    for (d, &xi) in dst.iter_mut().zip(src) {\n        d.write(poly(xi));\n    }\n}\n\nfn num_threads() -> usize {\n    static N: OnceLock<usize> = OnceLock::new();\n    *N.get_or_init(|| std::thread::available_parallelism().map_or(1, |n| n.get()))\n}\n\nfn eval_slice(s: &[f64]) -> Vec<f64> {\n    let n = s.len();\n    let mut out: Vec<f64> = Vec::with_capacity(n);\n    let dst = &mut out.spare_capacity_mut()[..n];\n    let threads = num_threads().min(n / MIN_CHUNK);\n\n    if threads <= 1 {\n        fill(s, dst);\n    } else {\n        let queue = Mutex::new(s.chunks(BLOCK).zip(dst.chunks_mut(BLOCK)));\n        let work = || loop {\n            // The lock guard is dropped at the end of this statement,\n            // so blocks are computed without holding the lock.\n            let next = queue.lock().unwrap().next();\n            let Some((src, d)) = next else { break };\n            fill(src, d);\n        };\n        std::thread::scope(|scope| {\n            for _ in 1..threads {\n                scope.spawn(&work);\n            }\n            // The calling thread works too.\n            work();\n        });\n    }\n\n    // SAFETY: the blocks cover all n slots and each was written by `fill`; the\n    // scope joins all threads before this point and propagates any panic.\n    unsafe { out.set_len(n) };\n    out\n}\n\n#[pyfunction]\nfn solve<'py>(py: Python<'py>, x: PyReadonlyArray1<'py, f64>) -> Bound<'py, PyArray1<f64>> {\n    let view = x.as_array();\n    let out: Vec<f64> = match view.as_slice() {\n        Some(s) => eval_slice(s),\n        // Strided or reversed input: follow the logical element order.\n        None => view.iter().map(|&xi| poly(xi)).collect(),\n    };\n    out.into_pyarray(py)\n}\n\n#[pymodule]\nfn rust_solve(m: &Bound<'_, PyModule>) -> PyResult<()> {\n    m.add_function(wrap_pyfunction!(solve, m)?)?;\n    Ok(())\n}"
    }
   ]
  }
 ]
};
