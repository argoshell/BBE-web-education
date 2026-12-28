// Fixtures for Severino's Evolving_Interaction (perceptual crossing). main.cpp is included with its main() renamed, so
// GenPhenMapping and FitnessFunction1 are the original code; the two loops below repeat those of FitnessFunction1 (one
// trial, with positions recorded) and TimescaleAnalysis (for chosen steps, without its cut at 0.95).

#define main severino_main
#include "main.cpp"
#undef main

#include <cstdio>
#include <vector>

static void arr(const std::vector<double> &v) { printf("["); for (size_t i = 0; i < v.size(); i++) printf("%s%.17g", i ? "," : "", v[i]); printf("]"); }

static void setup(PerceptualCrosser &A, TVector<double> &p) {
  A.NervousSystem.SetCircuitSize(N);
  int k = 1;
  for (int i = 1; i <= N; i++) A.NervousSystem.SetNeuronTimeConstant(i, p(k++));
  for (int i = 1; i <= N; i++) A.NervousSystem.SetNeuronBias(i, p(k++));
  for (int i = 1; i <= N; i++) for (int j = 1; j <= N; j++) A.NervousSystem.SetConnectionWeight(i, j, p(k++));
  for (int i = 1; i <= N; i++) A.SetSensorWeight(i, p(k++));
}

static double wrapped(double x) { if (x >= SpaceSize) x -= SpaceSize; if (x < 0.0) x += SpaceSize; return x; }

int main() {
  RandomState rs(11);
  printf("{\"genomes\": [");
  const double steps[] = {0.0005, 0.002, 0.01, 0.03, 0.2};
  for (int g = 0; g < 4; g++) {
    TVector<double> v(1, VectSize), p(1, VectSize);
    for (int i = 1; i <= VectSize; i++) v(i) = rs.UniformRandom(-1.0, 1.0);
    GenPhenMapping(v, p);
    std::vector<double> gene, phen, x1, x2, s1, scale;
    for (int i = 1; i <= VectSize; i++) { gene.push_back(v(i)); phen.push_back(p(i)); }
    PerceptualCrosser A(1, N), B(-1, N);
    setup(A, p); setup(B, p);
    A.Reset(100); B.Reset(200);
    int n = 0;
    for (double time = 0; time < RunDuration; time += StepSize, n++) {
      double sh1 = wrapped(A.pos + Shadow), sh2 = wrapped(B.pos + Shadow);
      A.Sense(B.pos, sh2, Fixed2); B.Sense(A.pos, sh1, Fixed1);
      A.Step(StepSize); B.Step(StepSize);
      if (n % 1000 == 999) { x1.push_back(A.pos); x2.push_back(B.pos); s1.push_back(A.NervousSystem.NeuronState(3)); }
    }
    for (double h : steps) {
      A.Reset(300); B.Reset(400);
      double total = 0.0; int count = 0;
      for (double time = 0; time < RunDurationMap; time += StepSize) {
        A.Sense(B.pos, 999999999, 999999999); B.Sense(A.pos, 999999999, 999999999);
        A.Step(StepSize); B.Step(h);
        double dist = fabs(B.pos - A.pos);
        if (dist > HalfSpace) dist = SpaceSize - dist;
        if (time > TransDurationMap) { if (dist < CloseEnoughRange) dist = CloseEnoughRange; total += dist; count++; }
      }
      scale.push_back(1 - ((total / count) - CloseEnoughRange) / (HalfSpace - CloseEnoughRange));
    }
    printf("%s\n{\"genes\": ", g ? "," : ""); arr(gene);
    printf(", \"phenotype\": "); arr(phen);
    printf(", \"x1\": "); arr(x1); printf(", \"x2\": "); arr(x2); printf(", \"y3\": "); arr(s1);
    printf(", \"timescale\": "); arr(scale);
    if (g < 2) printf(", \"fitness\": %.17g", FitnessFunction1(v, rs));
    printf("}");
  }
  printf("], \"steps\": "); arr(std::vector<double>(steps, steps + 5)); printf("}\n");
  return 0;
}
