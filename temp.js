// ===== SOLUTION 1: MIN HEAP (BEST FOR MOST CASES) =====
class MinHeap {
    constructor() {
        this.heap = [];
    }

    push(val) {
        this.heap.push(val);
        this.bubbleUp(this.heap.length - 1);
    }

    pop() {
        if (this.heap.length === 0) return null;
        if (this.heap.length === 1) return this.heap.pop();

        const min = this.heap[0];
        this.heap[0] = this.heap.pop();
        this.bubbleDown(0);
        return min;
    }

    peek() {
        return this.heap[0];
    }

    size() {
        return this.heap.length;
    }

    bubbleUp(index) {
        while (index > 0) {
            const parentIndex = Math.floor((index - 1) / 2);
            if (this.heap[parentIndex] <= this.heap[index]) break;

            [this.heap[parentIndex], this.heap[index]] = [this.heap[index], this.heap[parentIndex]];
            index = parentIndex;
        }
    }

    bubbleDown(index) {
        while (true) {
            let smallest = index;
            const left = 2 * index + 1;
            const right = 2 * index + 2;

            if (left < this.heap.length && this.heap[left] < this.heap[smallest]) {
                smallest = left;
            }
            if (right < this.heap.length && this.heap[right] < this.heap[smallest]) {
                smallest = right;
            }

            if (smallest === index) break;

            [this.heap[index], this.heap[smallest]] = [this.heap[smallest], this.heap[index]];
            index = smallest;
        }
    }
}

function findKthLargestHeap(nums, k) {
    const minHeap = new MinHeap();

    // Add first k elements to heap
    for (let i = 0; i < k; i++) {
        minHeap.push(nums[i]);
    }

    // For remaining elements, if larger than heap root, replace root
    for (let i = k; i < nums.length; i++) {
        if (nums[i] > minHeap.peek()) {
            minHeap.pop();
            minHeap.push(nums[i]);
        }
    }

    return minHeap.peek();
}

// ===== SOLUTION 2: QUICKSELECT (BEST AVERAGE CASE) =====
function findKthLargestQuickSelect(nums, k) {
    // Convert to 0-based index for kth largest
    const targetIndex = nums.length - k;

    function quickSelect(left, right) {
        const pivotIndex = partition(left, right);

        if (pivotIndex === targetIndex) {
            return nums[pivotIndex];
        } else if (pivotIndex < targetIndex) {
            return quickSelect(pivotIndex + 1, right);
        } else {
            return quickSelect(left, pivotIndex - 1);
        }
    }

    function partition(left, right) {
        // Choose random pivot to avoid worst case
        const randomIndex = left + Math.floor(Math.random() * (right - left + 1));
        [nums[randomIndex], nums[right]] = [nums[right], nums[randomIndex]];

        const pivot = nums[right];
        let i = left;

        for (let j = left; j < right; j++) {
            if (nums[j] <= pivot) {
                [nums[i], nums[j]] = [nums[j], nums[i]];
                i++;
            }
        }

        [nums[i], nums[right]] = [nums[right], nums[i]];
        return i;
    }

    return quickSelect(0, nums.length - 1);
}

// ===== SOLUTION 3: SORTING (SIMPLEST) =====
function findKthLargestSort(nums, k) {
    nums.sort((a, b) => b - a);
    return nums[k - 1];
}

// ===== SOLUTION 4: PARTIAL SORTING (GOOD FOR SMALL K) =====
function findKthLargestPartialSort(nums, k) {
    // Use selection sort for first k elements
    for (let i = 0; i < k; i++) {
        let maxIndex = i;
        for (let j = i + 1; j < nums.length; j++) {
            if (nums[j] > nums[maxIndex]) {
                maxIndex = j;
            }
        }
        [nums[i], nums[maxIndex]] = [nums[maxIndex], nums[i]];
    }
    return nums[k - 1];
}

// ===== TEST EXAMPLES =====
function runTests() {
    const testCases = [
        { nums: [3, 2, 1, 5, 6, 4], k: 2, expected: 5 },
        { nums: [3, 2, 3, 1, 2, 4, 5, 5, 6], k: 4, expected: 4 },
        { nums: [1], k: 1, expected: 1 },
        { nums: [7, 10, 4, 3, 20, 15], k: 3, expected: 10 },
        { nums: [3, 2, 3, 1, 2, 4, 5, 5, 6], k: 4, expected: 4 }
    ];

    console.log("Testing all solutions:");

    testCases.forEach((test, index) => {
        console.log(`\nTest Case ${index + 1}: nums = [${test.nums}], k = ${test.k}`);
        console.log(`Expected: ${test.expected}`);

        // Test heap solution
        const heapResult = findKthLargestHeap([...test.nums], test.k);
        console.log(`Min Heap: ${heapResult} ${heapResult === test.expected ? '✓' : '✗'}`);

        // // Test quickselect solution
        // const quickResult = findKthLargestQuickSelect([...test.nums], test.k);
        // console.log(`QuickSelect: ${quickResult} ${quickResult === test.expected ? '✓' : '✗'}`);

        // // Test sorting solution
        // const sortResult = findKthLargestSort([...test.nums], test.k);
        // console.log(`Sorting: ${sortResult} ${sortResult === test.expected ? '✓' : '✗'}`);

        // // Test partial sort solution
        // const partialResult = findKthLargestPartialSort([...test.nums], test.k);
        // console.log(`Partial Sort: ${partialResult} ${partialResult === test.expected ? '✓' : '✗'}`);
    });
}

// Run the tests
runTests();