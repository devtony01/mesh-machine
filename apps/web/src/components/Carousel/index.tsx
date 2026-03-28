import { Group, Image, Paper, Stack, Text } from '@mantine/core';
import { Carousel as MantineCarousel } from '@mantine/carousel';

import classes from './Carousel.module.css';

interface TextureCarouselProps {
  uris: string[];
  title?: string;
}

const TextureCarousel = ({ uris, title = 'Textures' }: TextureCarouselProps) => {
  const slides = uris.map((uri, index) => (
    <MantineCarousel.Slide key={`${uri}-${index}`}>
      <Image src={uri} h={112} fit="contain" radius="sm" alt={`Texture ${index + 1}`} />
    </MantineCarousel.Slide>
  ));

  return (
    <Paper className={classes.panel} withBorder radius="md">
      <Group justify="space-between" wrap="nowrap" mb={6}>
        <Text size="xs" fw={700}>{title}</Text>
        <Text size="10px" c="dimmed">{uris.length}</Text>
      </Group>
      {uris.length ? (
        <MantineCarousel
          className={classes.carousel}
          withIndicators
          withControls={uris.length > 1}
          height={112}
          slideSize="100%"
          slideGap={8}
          emblaOptions={{ loop: uris.length > 1 }}
          classNames={{
            controls: classes.carouselControls,
            indicator: classes.carouselIndicator,
          }}
          previousControlProps={{ 'aria-label': 'Previous texture' }}
          nextControlProps={{ 'aria-label': 'Next texture' }}
        >
          {slides}
        </MantineCarousel>
      ) : (
        <Stack className={classes.empty} align="center" justify="center" gap={6}>
          <Text size="xs" c="dimmed">
            No textures available.
          </Text>
        </Stack>
      )}
    </Paper>
  );
};

export default TextureCarousel;
