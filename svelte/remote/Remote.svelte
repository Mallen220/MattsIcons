<!-- header -->
<script lang="ts">
  import Icon from "./Icon.svelte";
  import { art, next } from "./remote";

  // read while this component is being created, before the next icon overwrites it
  const { name, defaults } = next;
  // svelte-ignore custom_element_props_identifier
  let props: Record<string, any> = $props();
  const icon = $derived($art[name]);
</script>

<!-- empty until the art has arrived, but already the right size -->
<Icon viewBox="0 0 24 24" paint={{}} soft="" {...icon} {...defaults} width={undefined} height={undefined} {...props} />
