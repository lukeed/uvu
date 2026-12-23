<script lang="ts">
  let { count = 5 }: { count?: number } = $props();

  function increment() {
    count++;
  }

  function decrement() {
    count--;
  }
</script>

<button id="decr" onclick={decrement}>--</button>
<span>{count}</span>
<button id="incr" onclick={increment}>++</button>
